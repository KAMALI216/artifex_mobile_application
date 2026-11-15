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
    """Fast character/subword token estimator."""
    if not text:
        return 0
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

    try:
        from src.database import get_supabase_client, memory_db
        memory_db.ai_jobs[job_id] = {
            "id": job_id,
            "user_id": user_id,
            "type": "describe",
            "job_type": "describe",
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
            },
            "created_at": now,
            "updated_at": now,
        }
        client = get_supabase_client()
        if client:
            client.table("ai_jobs").insert({
                "id": job_id,
                "user_id": user_id,
                "type": "describe",
                "status": "succeeded",
                "model_name": model_name,
                "latency_ms": latency_ms,
                "input": memory_db.ai_jobs[job_id]["input"],
                "output": memory_db.ai_jobs[job_id]["output"]
            }).execute()
    except Exception:
        pass

    return log_entry
