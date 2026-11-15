"""
In-process TTL cache for ML service feature embeddings and recommendations using cachetools.
"""

from typing import Any, Optional

from cachetools import TTLCache  # type: ignore[import-untyped]

# Default in-process TTL cache: 500 items, 10 minutes TTL
ml_ttl_cache: TTLCache = TTLCache(maxsize=500, ttl=600)


def get_ml_cached(key: str) -> Optional[Any]:
    return ml_ttl_cache.get(key)


def set_ml_cached(key: str, value: Any) -> None:
    ml_ttl_cache[key] = value


def invalidate_ml_cache(key: Optional[str] = None) -> None:
    if key:
        ml_ttl_cache.pop(key, None)
    else:
        ml_ttl_cache.clear()
