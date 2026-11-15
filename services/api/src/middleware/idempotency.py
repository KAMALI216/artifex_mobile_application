"""
Idempotency Key Manager for Artifex API.
Ensures critical write mutations (order creation, RFQ bids, payment transitions, AI jobs)
are strictly executed exactly once even under network retries or client double-submits.
"""

import hashlib
import json
import threading
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException, status

from src.database import get_supabase_client, memory_db

_idempotency_lock = threading.Lock()


def hash_payload(data: Any) -> str:
    """Computes SHA-256 digest of normalized payload."""
    try:
        if isinstance(data, (dict, list)):
            serialized = json.dumps(data, sort_keys=True)
        else:
            serialized = str(data)
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    except Exception:
        return hashlib.sha256(str(data).encode("utf-8")).hexdigest()


class IdempotencyManager:
    """
    Tracks idempotency keys across memory_db and Supabase idempotency_keys table.
    """

    @classmethod
    def check_and_lock(
        cls, user_id: str, idempotency_key: str, payload_hash: str
    ) -> Optional[Dict[str, Any]]:
        """
        Returns cached response dict if already completed.
        Raises HTTP 409 if currently in progress.
        Raises HTTP 422 if reused with different payload.
        Returns None if key is fresh and acquired lock.
        """
        scoped_key = f"{user_id}:{idempotency_key}"

        with _idempotency_lock:
            cached = memory_db.idempotency_keys.get(scoped_key)
            if cached:
                if cached.get("payload_hash") != payload_hash:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Idempotency key '{idempotency_key}' was previously used with different parameters.",
                    )
                if cached.get("status") == "processing":
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"A request with idempotency key '{idempotency_key}' is currently in progress.",
                    )
                # Completed: return cached response
                return cached.get("response")

            # Check database if available
            client = get_supabase_client()
            if client:
                try:
                    res = (
                        client.table("idempotency_keys")
                        .select("*")
                        .eq("key", scoped_key)
                        .maybe_single()
                        .execute()
                    )
                    if res.data:
                        item = res.data
                        if item.get("payload_hash") != payload_hash:
                            raise HTTPException(
                                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                                detail=f"Idempotency key '{idempotency_key}' was previously used with different parameters.",
                            )
                        if item.get("status") == "processing":
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail=f"A request with idempotency key '{idempotency_key}' is currently in progress.",
                            )
                        memory_db.idempotency_keys[scoped_key] = item
                        return item.get("response")
                except HTTPException:
                    raise
                except Exception:
                    pass

            # Fresh key - mark as processing
            memory_db.idempotency_keys[scoped_key] = {
                "key": scoped_key,
                "user_id": user_id,
                "payload_hash": payload_hash,
                "status": "processing",
                "response": None,
            }
            return None

    @classmethod
    def record_completed(
        cls, user_id: str, idempotency_key: str, payload_hash: str, response_data: Dict[str, Any]
    ) -> None:
        """Saves completed response to satisfy future replays."""
        scoped_key = f"{user_id}:{idempotency_key}"
        with _idempotency_lock:
            record = {
                "key": scoped_key,
                "user_id": user_id,
                "payload_hash": payload_hash,
                "status": "completed",
                "response": response_data,
            }
            memory_db.idempotency_keys[scoped_key] = record

            client = get_supabase_client()
            if client:
                try:
                    client.table("idempotency_keys").upsert(record).execute()
                except Exception:
                    pass

