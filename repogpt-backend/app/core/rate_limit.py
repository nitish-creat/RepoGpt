"""
Lightweight in-memory sliding-window rate limiters.

Caveat: Intended for single-worker deployments (e.g. `uvicorn --workers 1` on
Hugging Face Spaces). Multi-worker or distributed deployments should enforce
rate limits in Redis or an upstream reverse proxy / CDN.
"""

from collections import defaultdict, deque
import math
import threading
import time
from typing import Callable

from fastapi import Depends, HTTPException, Request, status

from app.auth import CurrentUser, get_current_user
from app.core.config import settings


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by arbitrary string."""

    def __init__(self, *, window_seconds: float = 60.0) -> None:
        self._window_seconds = float(window_seconds)
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check_and_record(
        self,
        key: str,
        limit: int,
        *,
        now: float | None = None,
    ) -> tuple[bool, int]:
        """
        Records a hit if below `limit` within the window.
        Returns `(allowed, retry_after_seconds)`.
        """
        if limit <= 0:
            return False, int(math.ceil(self._window_seconds))

        current = time.monotonic() if now is None else float(now)
        cutoff = current - self._window_seconds

        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                oldest = bucket[0]
                retry_after = max(1, int(math.ceil((oldest + self._window_seconds) - current)))
                return False, retry_after

            bucket.append(current)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


_user_ai_limiter = SlidingWindowRateLimiter(window_seconds=60.0)
_public_ip_limiter = SlidingWindowRateLimiter(window_seconds=60.0)


def reset_rate_limiters() -> None:
    """Clears all in-memory rate limit buckets (for unit tests)."""
    _user_ai_limiter.reset()
    _public_ip_limiter.reset()


def extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for") or ""
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_user_ai_rate_limit(
    current_user: CurrentUser = Depends(get_current_user),
) -> CurrentUser:
    """Rate limits expensive per-user LLM chat and artifact generation calls."""
    limit = int(settings.rate_limit_user_per_minute)
    allowed, retry_after = _user_ai_limiter.check_and_record(
        f"user:{current_user.id}", limit
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many AI requests right now (limit {limit}/min). Please wait {retry_after}s and try again.",
            headers={"Retry-After": str(retry_after)},
        )
    return current_user


def enforce_public_ip_rate_limit(request: Request) -> str:
    """Rate limits unauthenticated public endpoints per client IP."""
    ip = extract_client_ip(request)
    limit = int(settings.rate_limit_ip_per_minute)
    allowed, retry_after = _public_ip_limiter.check_and_record(f"ip:{ip}", limit)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests from this IP (limit {limit}/min). Please wait {retry_after}s and try again.",
            headers={"Retry-After": str(retry_after)},
        )
    return ip
