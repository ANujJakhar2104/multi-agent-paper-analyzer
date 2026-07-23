"""
FastAPI entrypoint. Exposes:
  POST /api/analyze        - start a job (PDF upload, PDF URL, or raw text)
  GET  /api/jobs/{job_id}  - poll status: trace log, review scores, final brief

Jobs run in a thread pool (the LangGraph run is synchronous under the
hood since the Groq SDK call is blocking) so multiple analyses can be
in flight without blocking the event loop, and the frontend can poll
for live agent-by-agent progress.
"""
from __future__ import annotations

import logging
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

from dotenv import load_dotenv

load_dotenv()  # must run before graph/llm_client read GROQ_API_KEY from os.environ

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .graph import compiled_graph
from .pdf_utils import extract_text_from_pdf_bytes, fetch_pdf_from_url

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("vilambo.main")

app = FastAPI(title="Vilambo Research Paper Analyzer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

executor = ThreadPoolExecutor(max_workers=4)

# In-memory job store. Fine for a take-home assignment; swap for Redis
# (already used elsewhere in the assignment's suggested stack) if this
# needs to survive a restart or scale beyond one process.
JOBS: dict[str, dict] = {}


class JobStatus(BaseModel):
    job_id: str
    status: str  # "running" | "done" | "error"
    current_node: Optional[str] = None
    trace: list = []
    review_scores: dict = {}
    research_brief: Optional[dict] = None
    error: Optional[str] = None


def _run_job(job_id: str, paper_text: str, source_name: str) -> None:
    try:
        JOBS[job_id]["status"] = "running"
        final_state = None
        for event in compiled_graph.stream(
            {"paper_text": paper_text, "source_name": source_name},
            stream_mode="values",
        ):
            final_state = event
            JOBS[job_id]["trace"] = event.get("trace", [])
            JOBS[job_id]["review_scores"] = event.get("review_scores", {})
            JOBS[job_id]["current_node"] = event.get("current_node")

        JOBS[job_id]["status"] = "done"
        JOBS[job_id]["research_brief"] = (final_state or {}).get("research_brief")
    except Exception as exc:  # noqa: BLE001
        logger.exception("Job %s failed", job_id)
        JOBS[job_id]["status"] = "error"
        JOBS[job_id]["error"] = str(exc)


@app.post("/api/analyze", response_model=JobStatus)
async def analyze(
    file: Optional[UploadFile] = File(default=None),
    url: Optional[str] = Form(default=None),
    text: Optional[str] = Form(default=None),
):
    if not any([file, url, text]):
        raise HTTPException(400, "Provide one of: file, url, or text")

    if file is not None:
        data = await file.read()
        paper_text = extract_text_from_pdf_bytes(data)
        source_name = file.filename or "uploaded.pdf"
    elif url:
        data = await fetch_pdf_from_url(url)
        paper_text = extract_text_from_pdf_bytes(data)
        source_name = url
    else:
        if len(text.strip()) < 200:
            raise HTTPException(400, "Pasted text looks too short to be a paper")
        paper_text = text
        source_name = "pasted-text"

    job_id = str(uuid.uuid4())
    JOBS[job_id] = {
        "job_id": job_id, "status": "queued", "current_node": None,
        "trace": [], "review_scores": {}, "research_brief": None, "error": None,
    }
    executor.submit(_run_job, job_id, paper_text, source_name)
    return JOBS[job_id]


@app.get("/api/jobs/{job_id}", response_model=JobStatus)
async def get_job(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job


@app.get("/api/health")
async def health():
    return {"status": "ok"}
