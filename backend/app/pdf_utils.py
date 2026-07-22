"""
PDF/text extraction. Supports:
  - an uploaded PDF file (bytes)
  - a URL pointing to a PDF (e.g. an arXiv link)
  - raw pasted text (bypasses parsing entirely)

Falls back gracefully: if PDF parsing fails or yields near-empty text,
callers should surface a clear error rather than silently feeding an
empty paper into the agent pipeline.
"""
from __future__ import annotations

import io
import logging
import re

import httpx
import pdfplumber

logger = logging.getLogger("vilambo.pdf_utils")

MIN_VIABLE_CHARS = 500  # below this, treat extraction as failed


def clean_text(text: str) -> str:
    """Collapse excessive whitespace/hyphenation artifacts from PDF extraction."""
    text = re.sub(r"-\n(?=\w)", "", text)          # de-hyphenate line breaks
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_text_from_pdf_bytes(data: bytes, max_pages: int = 60) -> str:
    """Extract and lightly clean text from PDF bytes, preserving page structure."""
    pages_text = []
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            for i, page in enumerate(pdf.pages):
                if i >= max_pages:
                    logger.warning("PDF exceeds max_pages=%s, truncating", max_pages)
                    break
                page_text = page.extract_text() or ""
                if page_text:
                    pages_text.append(page_text)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Failed to parse PDF: {exc}") from exc

    full_text = clean_text("\n\n".join(pages_text))
    if len(full_text) < MIN_VIABLE_CHARS:
        raise ValueError(
            "PDF parsed but yielded very little text — it may be a scanned "
            "image PDF without a text layer. Try pasting the text directly."
        )
    return full_text


async def fetch_pdf_from_url(url: str) -> bytes:
    """Download a PDF from a URL (e.g. an arXiv /pdf/ link)."""
    async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "")
        if "pdf" not in content_type and not url.lower().endswith(".pdf"):
            logger.warning("URL content-type is '%s', attempting parse anyway", content_type)
        return resp.content


def truncate_for_context(text: str, max_chars: int = 45_000) -> str:
    """
    Groq's context window is generous but not infinite, and long papers
    (with full appendices) can blow past sane prompt budgets. We keep the
    intro/methods/results-heavy front matter and the references section
    (needed by the Citation Extractor), trimming the middle if oversized.
    """
    if len(text) <= max_chars:
        return text

    head_budget = int(max_chars * 0.75)
    tail_budget = max_chars - head_budget
    head = text[:head_budget]
    tail = text[-tail_budget:]
    return f"{head}\n\n[... content truncated for length ...]\n\n{tail}"
