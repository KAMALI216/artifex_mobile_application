"""
Circuit Breaker Pattern for External Services and Third-Party LLM/Translation APIs.
States:
- CLOSED: Normal operation; requests pass through.
- OPEN: Failure threshold exceeded; requests fail fast to fallback without hitting downstream.
- HALF_OPEN: Recovery timeout elapsed; allows a canary probe to test downstream health.
"""

import asyncio
import time
from enum import Enum
from typing import Any, Callable, Coroutine, Dict, Optional


class CircuitState(str, Enum):
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"


class CircuitBreakerOpenException(Exception):
    """Raised when request is rejected because circuit breaker is OPEN."""
    pass


class CircuitBreaker:
    def __init__(
        self,
        name: str = "default",
        failure_threshold: int = 3,
        recovery_timeout_sec: float = 15.0,
        expected_exceptions: Optional[tuple] = None,
    ) -> None:
        self.name = name
        self.failure_threshold = failure_threshold
        self.recovery_timeout_sec = recovery_timeout_sec
        self.expected_exceptions = expected_exceptions or (Exception,)

        self.state: CircuitState = CircuitState.CLOSED
        self.consecutive_failures: int = 0
        self.last_failure_time: float = 0.0
        self.success_count: int = 0
        self.total_trips: int = 0
        self._lock = asyncio.Lock()

    def is_available(self) -> bool:
        """Checks if the circuit allows an outbound request."""
        now = time.time()
        if self.state == CircuitState.CLOSED:
            return True
        elif self.state == CircuitState.OPEN:
            if (now - self.last_failure_time) >= self.recovery_timeout_sec:
                self.state = CircuitState.HALF_OPEN
                return True
            return False
        elif self.state == CircuitState.HALF_OPEN:
            return True
        return False

    async def record_success(self) -> None:
        """Records a successful downstream response."""
        async with self._lock:
            self.consecutive_failures = 0
            self.success_count += 1
            if self.state in (CircuitState.HALF_OPEN, CircuitState.OPEN):
                self.state = CircuitState.CLOSED

    async def record_failure(self, error: Exception) -> None:
        """Records a downstream failure and trips circuit if threshold exceeded."""
        async with self._lock:
            self.consecutive_failures += 1
            self.last_failure_time = time.time()
            if self.consecutive_failures >= self.failure_threshold:
                if self.state != CircuitState.OPEN:
                    self.total_trips += 1
                self.state = CircuitState.OPEN

    async def call(
        self,
        func: Callable[..., Coroutine[Any, Any, Any]],
        fallback: Optional[Callable[..., Coroutine[Any, Any, Any]]] = None,
        *args: Any,
        **kwargs: Any,
    ) -> Any:
        """
        Executes func through the circuit breaker.
        If circuit is OPEN or func fails, executes fallback if provided.
        """
        if not self.is_available():
            if fallback:
                return await fallback(*args, **kwargs)
            raise CircuitBreakerOpenException(f"Circuit '{self.name}' is OPEN. Requests blocked.")

        try:
            result = await func(*args, **kwargs)
            await self.record_success()
            return result
        except self.expected_exceptions as exc:
            await self.record_failure(exc)
            if fallback:
                return await fallback(*args, **kwargs)
            raise

    def get_stats(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "state": self.state.value,
            "consecutive_failures": self.consecutive_failures,
            "total_trips": self.total_trips,
            "last_failure_time": self.last_failure_time,
            "recovery_timeout_sec": self.recovery_timeout_sec,
        }


# Global circuit breakers for ML and translation
translation_circuit_breaker = CircuitBreaker(
    name="third_party_translation",
    failure_threshold=3,
    recovery_timeout_sec=10.0,
)

llm_circuit_breaker = CircuitBreaker(
    name="third_party_llm",
    failure_threshold=3,
    recovery_timeout_sec=15.0,
)

