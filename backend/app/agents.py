"""
Node functions for the LangGraph workflow. Each function takes the
current GraphState and returns a partial-state update (LangGraph merges
dict returns into state). Nodes are intentionally thin: they build a
prompt, call the LLM via llm_client.call_structured, log to the trace,
and return. All orchestration/branching logic lives in graph.py.
"""
from __future__ import annotations

import logging

from . import prompts
from .llm_client import call_structured
from .pdf_utils import truncate_for_context
from .state import (
    GraphState,
    PaperAnalysis,
    ExecutiveSummary,
    CitationList,
    KeyInsights,
    ReviewResult,
)

logger = logging.getLogger("vilambo.agents")


def _log(state: GraphState, agent: str, action: str, detail: str, score: int | None = None) -> list:
    trace = list(state.get("trace", []))
    trace.append({"agent": agent, "action": action, "detail": detail, "score": score})
    return trace


# ---------------------------------------------------------------------------
# Boss / orchestrator
# ---------------------------------------------------------------------------

def boss_start(state: GraphState) -> dict:
    """Entry point: initializes control state and kicks off the Paper Analyzer."""
    trace = _log(state, "Boss Agent", "running", "Received paper, delegating to Paper Analyzer")
    return {
        "trace": trace,
        "retry_counts": {"analysis": 0, "summary": 0, "citations": 0, "insights": 0},
        "review_scores": {},
        "review_feedback": {},
        "current_node": "analyzer",
    }


def boss_combine(state: GraphState) -> dict:
    """Final step: assembles all approved outputs into the research brief."""
    analysis = state.get("analysis") or {}
    brief = {
        "metadata": analysis.get("metadata"),
        "research_analysis": {
            "problem_statement": analysis.get("problem_statement"),
            "methodology": analysis.get("methodology"),
            "experiments": analysis.get("experiments"),
            "key_findings": analysis.get("key_findings"),
        },
        "executive_summary": (state.get("summary") or {}).get("summary"),
        "citations": (state.get("citations") or {}).get("citations", []),
        "key_insights": state.get("insights"),
        "review_scores": state.get("review_scores"),
    }
    trace = _log(state, "Boss Agent", "approved", "All sections approved — research brief assembled")
    return {"research_brief": brief, "trace": trace, "current_node": "done"}


# ---------------------------------------------------------------------------
# Sub-agents
# ---------------------------------------------------------------------------

def _bump_retry(state: GraphState, section: str) -> dict:
    counts = dict(state.get("retry_counts", {}))
    counts[section] = counts.get(section, 0) + 1
    return counts


def paper_analyzer(state: GraphState) -> dict:
    text = truncate_for_context(state["paper_text"])
    counts = _bump_retry(state, "analysis")
    attempt_note = f" (attempt {counts['analysis']})" if counts["analysis"] > 1 else ""
    trace = _log(state, "Paper Analyzer", "running", f"Extracting methodology and findings{attempt_note}")
    try:
        result = call_structured(
            prompts.ANALYZER_SYSTEM,
            prompts.analyzer_user_prompt(text),
            PaperAnalysis,
        )
        return {"analysis": result.model_dump(), "trace": trace, "retry_counts": counts, "current_node": "review_analysis"}
    except Exception as exc:  # noqa: BLE001
        trace = _log(state, "Paper Analyzer", "running", f"ERROR: {exc}")
        return {"trace": trace, "error": str(exc), "retry_counts": counts, "current_node": "review_analysis"}


def summary_generator(state: GraphState) -> dict:
    counts = _bump_retry(state, "summary")
    attempt_note = f" (attempt {counts['summary']})" if counts["summary"] > 1 else ""
    trace = _log(state, "Summary Generator", "running", f"Writing executive summary{attempt_note}")
    result = call_structured(
        prompts.SUMMARY_SYSTEM,
        prompts.summary_user_prompt(state.get("analysis", {})),
        ExecutiveSummary,
    )
    return {"summary": result.model_dump(), "trace": trace, "retry_counts": counts, "current_node": "review_summary"}


def citation_extractor(state: GraphState) -> dict:
    text = truncate_for_context(state["paper_text"])
    counts = _bump_retry(state, "citations")
    attempt_note = f" (attempt {counts['citations']})" if counts["citations"] > 1 else ""
    trace = _log(state, "Citation Extractor", "running", f"Extracting citations and references{attempt_note}")
    result = call_structured(
        prompts.CITATION_SYSTEM,
        prompts.citation_user_prompt(text),
        CitationList,
    )
    return {"citations": result.model_dump(), "trace": trace, "retry_counts": counts, "current_node": "review_citations"}


def key_insights(state: GraphState) -> dict:
    counts = _bump_retry(state, "insights")
    attempt_note = f" (attempt {counts['insights']})" if counts["insights"] > 1 else ""
    trace = _log(state, "Key Insights", "running", f"Deriving takeaways and applications{attempt_note}")
    result = call_structured(
        prompts.INSIGHTS_SYSTEM,
        prompts.insights_user_prompt(state.get("analysis", {}), state.get("summary", {})),
        KeyInsights,
    )
    return {"insights": result.model_dump(), "trace": trace, "retry_counts": counts, "current_node": "review_insights"}


# ---------------------------------------------------------------------------
# Review agent (parameterized — one function reused for all four sections)
# ---------------------------------------------------------------------------

def _review(state: GraphState, section: str, output_key: str) -> dict:
    try:
        output = state.get(output_key)
        prior_feedback = state.get("review_feedback", {}).get(section, "")
        
        result = call_structured(
            prompts.REVIEWER_SYSTEM,
            prompts.reviewer_user_prompt(
                section, output, truncate_for_context(state["paper_text"], 4000), prior_feedback
            ),
            ReviewResult,
            temperature=0.0,
        )

        scores = dict(state.get("review_scores", {}))
        scores[section] = result.score
        feedback = dict(state.get("review_feedback", {}))
        feedback[section] = result.feedback

        approved = result.score >= 7
        action = "approved" if approved else "retrying"
        trace = _log(
            state, "Review Agent", action,
            f"{section}: {result.feedback}", score=result.score,
        )
        
        return {
            "review_scores": scores,
            "review_feedback": feedback,
            "trace": trace,
        }
        
    except Exception as e:
        error_msg = f"ERROR: {str(e)}"
        
        # Return a failing score so the LangGraph retry loop handles it gracefully
        scores = dict(state.get("review_scores", {}))
        scores[section] = 1
        
        feedback = dict(state.get("review_feedback", {}))
        feedback[section] = "Review failed due to API error."
        
        trace = _log(
            state, "Review Agent", "error",
            error_msg, score=1,
        )
        
        return {
            "review_scores": scores,
            "review_feedback": feedback,
            "trace": trace,
        }


def review_analysis(state: GraphState) -> dict:
    return _review(state, "analysis", "analysis")


def review_summary(state: GraphState) -> dict:
    return _review(state, "summary", "summary")


def review_citations(state: GraphState) -> dict:
    return _review(state, "citations", "citations")


def review_insights(state: GraphState) -> dict:
    return _review(state, "insights", "insights")
