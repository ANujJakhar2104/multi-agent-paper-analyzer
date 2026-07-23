"""
Thin wrapper around the Gemini API via LangChain that:
  - forces structured JSON output matching a given Pydantic model
  - handles retries and rate limits natively via LangChain
  - raises a clean error on failure so the graph can record it in the trace
"""
from __future__ import annotations

import logging
import os
from typing import Type, TypeVar

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import SystemMessage, HumanMessage
from pydantic import BaseModel

logger = logging.getLogger("vilambo.llm_client")

T = TypeVar("T", bound=BaseModel)

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.6-flash")
MAX_LLM_RETRIES = 3

def call_structured(
    system_prompt: str,
    user_prompt: str,
    output_model: Type[T],
    temperature: float = 0.2,
) -> T:
    """
    Call Gemini's chat completion in structured output mode.
    LangChain handles the schema mapping and internal retries for us.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Copy .env.example to .env and add your key."
        )

    try:
        # Initialize the LangChain Gemini client
        llm = ChatGoogleGenerativeAI(
            model=MODEL,
            temperature=temperature,
            google_api_key=api_key,
            max_retries=MAX_LLM_RETRIES
        )
        
        # Bind the Pydantic model directly to the LLM
        structured_llm = llm.with_structured_output(output_model)
        
        # Format the prompts into the expected message structure
        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ]
        
        # Invoke the model and return the validated Pydantic object
        result = structured_llm.invoke(messages)
        
        if result is None:
            raise ValueError("Model failed to parse structured output.")
            
        return result

    except Exception as e:
        logger.error("Gemini API call failed: %s", e)
        raise RuntimeError(f"LLM call failed: {e}")