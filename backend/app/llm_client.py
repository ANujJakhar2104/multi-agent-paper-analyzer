"""
Thin wrapper around the Groq API that:
  - forces structured JSON output matching a given Pydantic model
  - retries on transient failures / rate limits with exponential backoff
  - raises a clean error after exhausting retries so the graph can
    record it in the trace instead of crashing the whole run
"""
from __future__ import annotations

import json
import logging
import os
import time
from typing import Type, TypeVar

from groq import Groq, APIError, RateLimitError
from pydantic import BaseModel, ValidationError

logger = logging.getLogger("vilambo.llm_client")

T = TypeVar("T", bound=BaseModel)

MODEL = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
MAX_LLM_RETRIES = 3
BASE_BACKOFF_SECONDS = 2.0

_client: Groq | None = None


def get_client() -> Groq:
    global _client
    if _client is None:
        api_key = os.environ.get("GROQ_API_KEY")
        if not api_key:
            raise RuntimeError(
                "GROQ_API_KEY is not set. Copy .env.example to .env and add your key."
            )
        _client = Groq(api_key=api_key)
    return _client


def call_structured(
    system_prompt: str,
    user_prompt: str,
    output_model: Type[T],
    temperature: float = 0.2,
) -> T:
    """
    Call Groq's chat completion in JSON mode and parse the result into
    `output_model`. Retries on rate limits / transient API errors with
    exponential backoff, and once on a validation failure (re-prompting
    the model with the schema error so it can self-correct).
    """
    client = get_client()
    schema_hint = json.dumps(output_model.model_json_schema(), indent=2)
    full_system = (
        f"{system_prompt}\n\n"
        "Respond with ONLY valid JSON matching this schema, no markdown fences, "
        f"no commentary:\n{schema_hint}"
    )

    messages = [
        {"role": "system", "content": full_system},
        {"role": "user", "content": user_prompt},
    ]

    last_error: Exception | None = None
    for attempt in range(1, MAX_LLM_RETRIES + 1):
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=messages,
                temperature=temperature,
                response_format={"type": "json_object"},
                max_tokens=2048,
            )
            raw = response.choices[0].message.content
            try:
                return output_model.model_validate_json(raw)
            except ValidationError as ve:
                logger.warning("Validation failed on attempt %s: %s", attempt, ve)
                # Give the model one shot to self-correct against the error.
                messages.append({"role": "assistant", "content": raw})
                messages.append({
                    "role": "user",
                    "content": f"That JSON did not match the schema: {ve}. Return corrected JSON only.",
                })
                last_error = ve
                continue

        except RateLimitError as e:
            wait = BASE_BACKOFF_SECONDS * (2 ** (attempt - 1))
            logger.warning("Rate limited, backing off %.1fs (attempt %s)", wait, attempt)
            time.sleep(wait)
            last_error = e
        except APIError as e:
            wait = BASE_BACKOFF_SECONDS * (2 ** (attempt - 1))
            logger.warning("Groq API error, retrying in %.1fs: %s", wait, e)
            time.sleep(wait)
            last_error = e

    raise RuntimeError(f"LLM call failed after {MAX_LLM_RETRIES} attempts: {last_error}")
