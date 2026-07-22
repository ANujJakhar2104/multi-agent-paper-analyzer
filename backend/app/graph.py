"""
Wires the agent nodes into a LangGraph StateGraph implementing the
architecture from the assignment brief:

  boss_start -> analyzer -> review_analysis -[approved]-> summary_generator
                                 |-[score<7, retries left]-> analyzer (retry)
                                 |-[retries exhausted]-> summary_generator (proceed anyway, flagged)

  summary_generator -> review_summary -> (same pattern) -> citation_extractor
  citation_extractor -> review_citations -> (same pattern) -> key_insights
  key_insights -> review_insights -> (same pattern) -> boss_combine -> END

Each stage is capped at MAX_RETRIES_PER_AGENT retries (state.py) so a
stubborn low-quality output can never loop forever — it proceeds to the
next stage flagged with its last review score/feedback intact for
transparency in the final brief and UI.
"""
from __future__ import annotations

from langgraph.graph import StateGraph, END

from . import agents
from .state import GraphState, MAX_RETRIES_PER_AGENT, QUALITY_THRESHOLD

MAX_ATTEMPTS = MAX_RETRIES_PER_AGENT + 1  # initial attempt + N retries


def _route(state: GraphState, section: str, retry_node: str, next_node: str) -> str:
    score = state.get("review_scores", {}).get(section, 0)
    attempts = state.get("retry_counts", {}).get(section, 0)
    if score >= QUALITY_THRESHOLD:
        return next_node
    if attempts >= MAX_ATTEMPTS:
        return next_node  # exhausted retries — proceed anyway, flagged in trace/scores
    return retry_node


def route_after_analysis(state: GraphState) -> str:
    return _route(state, "analysis", "analyzer", "summary_generator")


def route_after_summary(state: GraphState) -> str:
    return _route(state, "summary", "summary_generator", "citation_extractor")


def route_after_citations(state: GraphState) -> str:
    return _route(state, "citations", "citation_extractor", "key_insights")


def route_after_insights(state: GraphState) -> str:
    return _route(state, "insights", "key_insights", "boss_combine")


def build_graph():
    graph = StateGraph(GraphState)

    graph.add_node("boss_start", agents.boss_start)
    graph.add_node("analyzer", agents.paper_analyzer)
    graph.add_node("review_analysis", agents.review_analysis)
    graph.add_node("summary_generator", agents.summary_generator)
    graph.add_node("review_summary", agents.review_summary)
    graph.add_node("citation_extractor", agents.citation_extractor)
    graph.add_node("review_citations", agents.review_citations)
    graph.add_node("key_insights", agents.key_insights)
    graph.add_node("review_insights", agents.review_insights)
    graph.add_node("boss_combine", agents.boss_combine)

    graph.set_entry_point("boss_start")
    graph.add_edge("boss_start", "analyzer")
    graph.add_edge("analyzer", "review_analysis")
    graph.add_conditional_edges(
        "review_analysis", route_after_analysis,
        {"analyzer": "analyzer", "summary_generator": "summary_generator"},
    )

    graph.add_edge("summary_generator", "review_summary")
    graph.add_conditional_edges(
        "review_summary", route_after_summary,
        {"summary_generator": "summary_generator", "citation_extractor": "citation_extractor"},
    )

    graph.add_edge("citation_extractor", "review_citations")
    graph.add_conditional_edges(
        "review_citations", route_after_citations,
        {"citation_extractor": "citation_extractor", "key_insights": "key_insights"},
    )

    graph.add_edge("key_insights", "review_insights")
    graph.add_conditional_edges(
        "review_insights", route_after_insights,
        {"key_insights": "key_insights", "boss_combine": "boss_combine"},
    )

    graph.add_edge("boss_combine", END)

    return graph.compile()


compiled_graph = build_graph()
