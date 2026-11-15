"""
In-database LLM Job Logging Module for Artifex NLP.
Logs LLM calls and latencies into ai_jobs (prompt hash, tokens, latency)
with zero external tracing service dependencies.
"""

import hashlib
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from pydantic import BaseModel

from src.config import get_ml_settings


class LLMExecutionLog(BaseModel):
    job_id: str
    user_id: str
    job_type: str = "nlp_draft"
    prompt_hash: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    latency_ms: int
    model_name: str
    status: str = "succeeded"
    created_at: str


def compute_prompt_hash(prompt_text: str) -> str:
    """Computes SHA-256 digest of input prompt for deterministic caching & audit."""
    return hashlib.sha256(prompt_text.encode("utf-8")).hexdigest()


def estimate_tokens(text: str) -> int:
    """Fast character/subword token estimator (~4 chars per token for English, ~2 for Indic scripts)."""
    if not text:
        return 0
    # For Indic script Unicode ranges, characters compress into more tokens
    indic_chars = sum(1 for ch in text if 0x0900 <= ord(ch) <= 0x0DFF)
    ascii_chars = len(text) - indic_chars
    return max(1, (ascii_chars // 4) + (indic_chars // 2))


def log_llm_execution(
    prompt_text: str,
    completion_text: str,
    latency_ms: int,
    user_id: str = "00000000-0000-0000-0000-000000000001",
    job_type: str = "nlp_draft",
    model_name: str = "artifex-structured-llm-v1",
    product_id: Optional[str] = None,
    extra_meta: Optional[Dict[str, Any]] = None,
) -> LLMExecutionLog:
    """
    Logs LLM call, prompt hash, tokens, and latency into ai_jobs queue table.
    Ensures complete operational visibility without any external telemetry services.
    """
    p_hash = compute_prompt_hash(prompt_text)
    p_tokens = estimate_tokens(prompt_text)
    c_tokens = estimate_tokens(completion_text)
    t_tokens = p_tokens + c_tokens

    job_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    log_entry = LLMExecutionLog(
        job_id=job_id,
        user_id=user_id,
        job_type=job_type,
        prompt_hash=p_hash,
        prompt_tokens=p_tokens,
        completion_tokens=c_tokens,
        total_tokens=t_tokens,
        latency_ms=latency_ms,
        model_name=model_name,
        status="succeeded",
        created_at=now,
    )

    # Attempt to persist directly to Supabase ai_jobs if available
    try:
        from supabase import create_client
        cfg = get_ml_settings()
        client = create_client(cfg.SUPABASE_URL, cfg.SUPABASE_SERVICE_ROLE_KEY)
        client.table("ai_jobs").insert({
            "id": job_id,
            "user_id": user_id,
            "type": "describe",
            "status": "succeeded",
            "model_name": model_name,
            "latency_ms": latency_ms,
            "input": {
                "prompt_hash": p_hash,
                "prompt_tokens": p_tokens,
                "product_id": product_id,
                "extra": extra_meta or {}
            },
            "output": {
                "completion_tokens": c_tokens,
                "total_tokens": t_tokens,
                "status": "completed"
            }
        }).execute()
    except Exception:
        # Gracefully handle when offline / testing
        pass

    return log_entry
