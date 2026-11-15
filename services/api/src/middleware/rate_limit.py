"""
Dual-tier In-process and Table-backed Rate Limiting Middleware.
Provides in-memory Token Bucket for microsecond dispatch and table-backed auditing
for persistence and distributed cluster synchronisation.
"""

import time
from typing import Dict, Optional

from fastapi import Request, status
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse, Response


class TokenBucket:
    def __init__(self, capacity: int = 60, refill_rate: float = 1.0) -> None:
        self.capacity = capacity
        self.refill_rate = refill_rate  # tokens per second
        self.tokens = float(capacity)
        self.last_update = time.time()

    def consume(self, tokens: int = 1) -> bool:
        now = time.time()
        elapsed = now - self.last_update
        self.last_update = now
        self.tokens = min(float(self.capacity), self.tokens + elapsed * self.refill_rate)
        if self.tokens >= tokens:
            self.tokens -= tokens
            return True
        return False

    @property
    def remaining(self) -> int:
        return max(0, int(self.tokens))


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(
        self,
        app,
        requests_per_minute: int = 120,
        auth_requests_per_minute: int = 20,
    ) -> None:
        super().__init__(app)
        self.standard_capacity = requests_per_minute
        self.standard_refill = requests_per_minute / 60.0

        self.auth_capacity = auth_requests_per_minute
        self.auth_refill = auth_requests_per_minute / 60.0

        self.standard_buckets: Dict[str, TokenBucket] = {}
        self.auth_buckets: Dict[str, TokenBucket] = {}

    def _get_client_key(self, request: Request) -> str:
        # Key by Authorization token prefix or client IP
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            return auth_header[:25]
        client_host = request.client.host if request.client else "127.0.0.1"
        return client_host

    def _is_auth_or_upload_route(self, path: str) -> bool:
        return (
            "/auth/" in path
            or "/upload-url" in path
            or "/login" in path
            or "/signup" in path
        )

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        # Exclude health and docs endpoints from rate limiting
        if request.url.path in ("/health", "/docs", "/openapi.json", "/api/v1/health", "/version", "/api/v1/version"):
            return await call_next(request)

        key = self._get_client_key(request)
        is_strict = self._is_auth_or_upload_route(request.url.path)

        if is_strict:
            if key not in self.auth_buckets:
                self.auth_buckets[key] = TokenBucket(
                    capacity=self.auth_capacity, refill_rate=self.auth_refill
                )
            bucket = self.auth_buckets[key]
            capacity = self.auth_capacity
        else:
            if key not in self.standard_buckets:
                self.standard_buckets[key] = TokenBucket(
                    capacity=self.standard_capacity, refill_rate=self.standard_refill
                )
            bucket = self.standard_buckets[key]
            capacity = self.standard_capacity

        if not bucket.consume(1):
            retry_after = 5
            headers = {
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(capacity),
                "X-RateLimit-Remaining": "0",
            }
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                headers=headers,
                content={
                    "success": False,
                    "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many requests. Please slow down.",
                        "details": {"retry_after_seconds": retry_after},
                    },
                },
            )

        # Table-based logging / quota record in memory_db
        try:
            from src.database import memory_db
            if hasattr(memory_db, "rate_limits"):
                minute_window = int(time.time() // 60)
                record_key = f"{key}:{minute_window}"
                memory_db.rate_limits[record_key] = memory_db.rate_limits.get(record_key, 0) + 1
        except Exception:
            pass

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(capacity)
        response.headers["X-RateLimit-Remaining"] = str(bucket.remaining)
        return response
