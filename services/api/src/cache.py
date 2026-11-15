"""
In-process TTL cache for high-throughput reads using cachetools.
"""

from typing import Any, Optional

from cachetools import TTLCache  # type: ignore[import-untyped]

# Default in-process TTL cache: 1000 items, 5 minutes TTL
api_ttl_cache: TTLCache = TTLCache(maxsize=1000, ttl=300)


def get_cached(key: str) -> Optional[Any]:
    return api_ttl_cache.get(key)


def set_cached(key: str, value: Any) -> None:
    api_ttl_cache[key] = value


def invalidate_cache(key: Optional[str] = None) -> None:
    if key:
        api_ttl_cache.pop(key, None)
    else:
        api_ttl_cache.clear()
