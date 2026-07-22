# AI-Powered Research Paper Analyzer

A multi-agent system that reads a research paper and produces a structured
research brief — problem statement, methodology, findings, an executive
summary, citations, and practical takeaways — with an automated Review
Agent that scores every section and triggers retries when quality falls
below threshold.

Built for the Vilambo AI Agent Developer Intern technical assignment.

- **Framework:** LangGraph (state-based multi-agent workflow)
- **LLM:** Groq (`llama-3.3-70b-versatile`)
- **Backend:** FastAPI
- **Frontend:** Next.js 14 (optional bonus UI)

## Architecture

```mermaid
graph TD;
	__start__([<p>__start__</p>]):::first
	boss_start(boss_start)
	analyzer(analyzer)
	review_analysis(review_analysis)
	summary_generator(summary_generator)
	review_summary(review_summary)
	citation_extractor(citation_extractor)
	review_citations(review_citations)
	key_insights(key_insights)
	review_insights(review_insights)
	boss_combine(boss_combine)
	__end__([<p>__end__</p>]):::last
	__start__ --> boss_start;
	analyzer --> review_analysis;
	boss_combine --> __end__;
	boss_start --> analyzer;
	citation_extractor --> review_citations;
	key_insights --> review_insights;
	summary_generator --> review_summary;
	review_analysis -.->|score < 7, retries left| analyzer;
	review_analysis -.->|approved or retries exhausted| summary_generator;
	review_summary -.->|score < 7, retries left| summary_generator;
	review_summary -.->|approved or retries exhausted| citation_extractor;
	review_citations -.->|score < 7, retries left| citation_extractor;
	review_citations -.->|approved or retries exhausted| key_insights;
	review_insights -.->|score < 7, retries left| key_insights;
	review_insights -.->|approved or retries exhausted| boss_combine;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc
```

### Agent roles

| Agent | Role |
|---|---|
| **Boss Agent** (`boss_start`, `boss_combine`) | Orchestrator. Kicks off the pipeline, initializes retry/score tracking, and assembles the final research brief once every section is approved. |
| **Paper Analyzer** | Extracts problem statement, methodology, experiments, key findings, and metadata (title/authors/year/venue). |
| **Summary Generator** | Writes a 150–200 word executive summary from the analysis. |
| **Citation Extractor** | Finds and organizes citations/references from the paper text. |
| **Key Insights** *(bonus)* | Derives practical takeaways, applications, and limitations from the analysis + summary. |
| **Review Agent** | Scores each sub-agent's output 1–10 on accuracy, completeness, and clarity. Score ≥ 7 → approved and the pipeline moves on. Score < 7 → the specific agent retries with the reviewer's feedback appended to its next prompt, up to **2 retries per agent** (3 attempts total). If retries are exhausted, the pipeline proceeds anyway with the low score visibly flagged in the trace and final brief, rather than stalling. |

### Why this shape

The brief's own sample diagram is sequential (analyzer → summary →
citations → insights, each gated by review), and I kept it that way rather
than fanning the three post-analysis agents out in parallel. Sequential
execution makes the retry bookkeeping and the "did section X's fix actually
land" feedback loop trivial to reason about and to show live in the UI. A
natural next step (see Limitations) is running Summary/Citations/Insights
concurrently once each has its own review gate, since none of them depend
on each other — only on the approved analysis.

### State schema

Defined in `backend/app/state.py` — `paper_text`, per-agent output dicts,
`review_scores`, `review_feedback` (used to re-prompt a retrying agent with
exactly what to fix), `retry_counts`, and a `trace` log the UI polls for
live progress.

## Repo layout

```
backend/
  app/
    state.py       # GraphState schema + Pydantic structured-output models
    pdf_utils.py    # PDF/URL text extraction, context-window truncation
    llm_client.py   # Groq call wrapper: JSON-mode structured outputs, retry/backoff
    prompts.py       # System prompts per agent
    agents.py         # Node functions (one per agent)
    graph.py           # LangGraph StateGraph wiring + conditional routing
    main.py             # FastAPI app: /api/analyze, /api/jobs/{id}
  requirements.txt
  .env.example
frontend/               # Next.js 14 bonus UI (upload, live agent progress, results)
samples/
  sample_paper.txt                    # sample input (synthetic paper — see note below)
  sample_output_research_brief.json   # expected output shape
architecture.mmd        # raw mermaid source for the diagram above
```

## Setup

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# edit .env and add your GROQ_API_KEY (free key: https://console.groq.com/keys)
uvicorn app.main:app --reload --port 8000
```

The API is now at `http://localhost:8000` (interactive docs at `/docs`).

### Frontend (optional bonus UI)

```bash
cd frontend
npm install
cp .env.local.example .env.local   # points NEXT_PUBLIC_API_BASE at the backend
npm run dev
```

Open `http://localhost:3000`, choose Upload PDF / PDF URL / Paste text, and
run the crew. The left panel shows each agent's live status, review score,
and retry count; the right panel renders the finished brief once it's done.

### Backend only (no UI)

```bash
curl -X POST http://localhost:8000/api/analyze \
  -F "url=https://arxiv.org/pdf/2005.11401"
# -> {"job_id": "...", "status": "queued", ...}

curl http://localhost:8000/api/jobs/<job_id>
# poll until "status": "done"
```

Or with a local file: `-F "file=@/path/to/paper.pdf"`, or pasted text:
`-F "text=..."`.

## Sample input/output

`samples/sample_paper.txt` is a **synthetic** paper written for this repo
(not a real publication) so it can be committed and shared without any
copyright concern, while still exercising every agent — it has a real
methodology, experiments, results with numbers, and a references section.
`samples/sample_output_research_brief.json` shows the expected output shape
for it. For the actual demo video, use a real paper (any arXiv PDF works,
e.g. via its `/pdf/` URL).

## Design notes

- **Structured outputs:** every agent call uses Groq's JSON mode with a
  Pydantic schema (`state.py`) injected into the system prompt and
  validated on the way back (`llm_client.py`). One self-correction round
  trip is allowed if the JSON doesn't validate before falling back to
  retry/backoff.
- **Error handling:** `llm_client.call_structured` retries transient
  Groq API errors and rate limits with exponential backoff (3 attempts).
  The Paper Analyzer node also catches and logs failures into the trace
  rather than crashing the whole job, so a bad first call is visible to
  the user instead of silently hanging.
- **Context management:** `pdf_utils.truncate_for_context` keeps the head
  (problem/methods/results) and tail (references, needed by the Citation
  Extractor) of long papers rather than naively truncating from the end,
  so long PDFs don't cost the Citation Extractor its source material.
- **Review feedback loop:** on a retry, the reviewer's prior feedback is
  passed back into the agent's next prompt (`review_feedback` in state),
  and the *next* review call is told this is a retry so it can verify the
  specific issue was actually fixed rather than re-scoring from scratch.

## Known limitations

- Summary/Citations/Insights run sequentially rather than in parallel —
  correct per the assignment's own diagram, but slower than it needs to be
  since none of the three depend on each other. Parallelizing with a
  proper LangGraph fan-in join is the natural next step.
- PDF parsing assumes a text layer (via `pdfplumber`); scanned image PDFs
  without OCR will raise a clear error rather than silently returning
  empty text — no OCR fallback is implemented.
- Job state is in-memory (`main.py`), so it doesn't survive a backend
  restart and won't scale past a single process — fine for this
  assignment's scope, would move to Redis (already in the suggested
  stack) for anything longer-lived.
- No streaming token-by-token output; the UI polls job status every 1.5s,
  which is simple and reliable but not as snappy as SSE/websockets would be.
