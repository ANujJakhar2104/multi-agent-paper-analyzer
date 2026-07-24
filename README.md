# Multi-Agent Research Paper Analyzer

A multi-agent AI system that ingests research papers and produces a structured research brief — problem statement, methodology, findings, an executive summary, literature context, and actionable takeaways — governed by an automated **Review Agent** that grades every section and executes auto-retries when quality falls below threshold.

- **Framework:** LangGraph (state-based multi-agent workflow)
- **LLM Engine:** Google Gemini API (`gemini-2.0-flash` / `gemini-3.5-flash`) via LangChain
- **Backend:** FastAPI (Python 3.10+)
- **Frontend:** Next.js 14, Tailwind CSS

---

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

## Agent Roles

| Agent | Role |
|---|---|
| **Boss Agent** (boss_start, boss_combine) | Orchestrator. Kicks off the graph execution, manages job state, coordinates UI updates, and assembles the final brief once all sections are approved. |
| **Paper Analyzer** | Deep technical scanner that extracts methodology, experimental setups, datasets, baseline comparisons, and empirical findings. |
| **Summary Generator** | Synthesizes an executive overview and distills 3–5 bulleted core findings without losing technical precision. |
| **Citation Extractor** | Audits references and maps out foundational papers, frameworks, and benchmark datasets used by the authors. |
| **Key Insights** | Derives practical real-world takeaways, engineering/software applications, and implicit limitations or edge cases. |
| **Review Agent** | Quality Control Gatekeeper. Evaluates each sub-agent's output on a scale of 1–10. Score ≥ 7 → approved. Score < 7 → re-prompts the sub-agent with specific feedback (up to 2 retries per agent). If retries are exhausted, the pipeline proceeds with the low score visibly flagged. |

## Repository Layout

```
backend/
  app/
    state.py        # GraphState schema + Pydantic structured-output models
    pdf_utils.py    # PDF/URL text extraction & head-tail context truncation
    llm_client.py   # Gemini call wrapper: Pydantic structured outputs & retries
    prompts.py      # System and user prompts for each agent
    agents.py       # LangGraph node functions with try/except error shielding
    graph.py        # LangGraph StateGraph wiring & conditional review routing
    main.py         # FastAPI application (/api/analyze, /api/jobs/{id})
  requirements.txt
  .env.example
frontend/           # Next.js 14 UI (Hero, upload workspace, live pipeline, research brief)
samples/
  sample_paper.txt  # Synthetic test paper for local validation
architecture.html   # Standalone interactive zoom/pan architecture diagram
```

## Setup & Execution

### 1. Backend Setup

```bash
cd backend
python -m venv .venv

# Activate Virtual Environment
source .venv/bin/activate       # On Windows: .venv\Scripts\activate

pip install -r requirements.txt
cp .env.example .env
```

Add your free Gemini API key to `backend/.env`:

```ini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.0-flash
```

Launch the FastAPI server:

```bash
uvicorn app.main:app --reload --port 8000
```

API interactive documentation will be available at http://localhost:8000/docs.

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

Click "Try it out ↓" to scroll straight to the interactive workspace.

Upload a research PDF, provide a PDF URL (e.g., arXiv link), or paste text directly.

Watch the live Pipeline Panel reflect node progress, active statuses, scores, and friendly error traces in real-time.

## Core Technical Features

- **Pydantic Structured Outputs:** Every agent call utilizes LangChain's native Pydantic binding (`with_structured_output`), enforcing strict JSON schemas for predictable rendering on the UI.
- **Node-Level Fault Tolerance:** Every agent node in `agents.py` is wrapped in `try...except` exception handling. If an LLM call fails or hits a rate limit, the node catches the error, logs a clean message to the trace, and returns a safe fallback score (1/10) to let LangGraph retry gracefully rather than crashing the process.
- **Smart Context Truncation:** `truncate_for_context` preserves both the head (abstract, introduction, methodology) and tail (conclusion, references) of long PDFs so Citation Extraction never loses its source context.
- **User-Friendly Error Sanitization:** Technical exceptions (API keys missing, scanned PDFs without OCR, API timeouts) are intercepted by `friendlyError()` on the frontend, hiding raw terminal stack traces behind clean, actionable alert banners.
- **Grade Card Research Brief:** Features a lab-notebook aesthetic with numbered sections, color-coded insight pillars (Takeaways / Applications / Limitations), and progress bars showing the exact scores awarded by the Review Agent.

## Known Limitations & Future Work

- **Sequential Execution:** Agents currently run sequentially to make state transitions and retry logs easy to trace visually. A natural performance upgrade is parallelizing the Summary, Citation, and Key Insights nodes after the Paper Analyzer completes.
- **Text-Only PDF Layer:** PDF extraction uses `pdfplumber`, which requires an embedded text layer. Scanned, image-only PDFs raise a clean notification suggesting OCR pre-processing.
- **In-Memory Job Storage:** Jobs are tracked in FastAPI memory (`main.py`) for speed during testing. In multi-server production environments, state persistence can be migrated to Redis or PostgreSQL.
