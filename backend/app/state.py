"""
State schema shared across all LangGraph nodes, plus the structured
(Pydantic) output models each agent is forced to return via Groq's
JSON mode. Keeping these separate from the agent logic makes the
state machine easy to reason about and easy to extend with new agents.
"""
from __future__ import annotations

from typing import Optional, TypedDict
from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Structured outputs (what each agent must return)
# ---------------------------------------------------------------------------

class PaperMetadata(BaseModel):
    title: str = Field(description="Title of the paper")
    authors: list[str] = Field(default_factory=list)
    year: Optional[str] = None
    venue: Optional[str] = Field(default=None, description="Conference/journal/arXiv")


class PaperAnalysis(BaseModel):
    problem_statement: str
    methodology: str
    experiments: str
    key_findings: list[str]
    metadata: PaperMetadata


class ExecutiveSummary(BaseModel):
    summary: str = Field(description="150-200 word executive summary")
    word_count: int


class Citation(BaseModel):
    text: str = Field(description="The citation as it appears / normalized")
    context: Optional[str] = Field(default=None, description="Why it's relevant, if inferable")


class CitationList(BaseModel):
    citations: list[Citation]
    total_found: int


class KeyInsights(BaseModel):
    takeaways: list[str]
    practical_applications: list[str]
    limitations: list[str] = Field(default_factory=list)


class ReviewResult(BaseModel):
    score: int = Field(ge=1, le=10, description="Quality score 1-10")
    feedback: str = Field(description="Specific, actionable feedback")
    approved: bool


# ---------------------------------------------------------------------------
# Graph state
# ---------------------------------------------------------------------------

class RetryCounts(TypedDict):
    analysis: int
    summary: int
    citations: int
    insights: int


class ReviewScores(TypedDict, total=False):
    analysis: int
    summary: int
    citations: int
    insights: int


class AgentTrace(TypedDict):
    """One row of the audit log shown in the UI's progress panel."""
    agent: str
    action: str          # "running" | "reviewed" | "retrying" | "approved"
    detail: str
    score: Optional[int]


class GraphState(TypedDict, total=False):
    # input
    paper_text: str
    source_name: str

    # agent outputs
    analysis: Optional[dict]        # PaperAnalysis.model_dump()
    summary: Optional[dict]         # ExecutiveSummary.model_dump()
    citations: Optional[dict]       # CitationList.model_dump()
    insights: Optional[dict]        # KeyInsights.model_dump()

    # QC
    review_scores: ReviewScores
    review_feedback: dict           # agent_name -> latest feedback string
    retry_counts: RetryCounts

    # control / observability
    trace: list[AgentTrace]
    current_node: str
    error: Optional[str]

    # final combined output
    research_brief: Optional[dict]


MAX_RETRIES_PER_AGENT = 2
QUALITY_THRESHOLD = 7
