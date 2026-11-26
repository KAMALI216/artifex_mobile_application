"""
Artifex Core API Application Entrypoint.
"""

from contextlib import asynccontextmanager
from typing import List

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from src.cache import api_ttl_cache  # noqa: F401 (TTL caching export)
from src.config import get_settings
from src.database import close_db_pool, init_db_pool
from src.logging_config import setup_json_logging
from src.middleware.rate_limit import RateLimitMiddleware
from src.middleware.request_id import RequestIDMiddleware
from src.middleware.security_headers import SecurityHeadersMiddleware
from src.routers import admin, ai, analytics, auth, catalog, chat, cooperative, image, insight, insights, offers, order, pricing, reviews, rfq, shipping, voice

# Initialize structured JSON logging
setup_json_logging("artifex-api")

# In-process rate limiter
limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize database pool
    await init_db_pool()
    yield
    # Shutdown: close connections
    await close_db_pool()


def create_app() -> FastAPI:
    settings = get_settings()

    # Sentry performance and error tracking (Phase 10)
    if settings.is_sentry_enabled:
        try:
            import sentry_sdk
            from sentry_sdk.integrations.fastapi import FastApiIntegration
            sentry_sdk.init(
                dsn=settings.SENTRY_DSN,
                environment=settings.ENVIRONMENT,
                release=settings.SENTRY_RELEASE,
                traces_sample_rate=1.0,
                integrations=[FastApiIntegration()],
            )
        except Exception:
            pass

    app = FastAPI(
        title="Artifex Core API Service",
        description="Backend API for Marginalized Indian Artisans and B2B Buyers",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.limiter = limiter

    # Security Headers Middleware (OWASP protection)
    app.add_middleware(SecurityHeadersMiddleware)

    # Request-ID Middleware (Tracing & Correlation)
    app.add_middleware(RequestIDMiddleware)

    # CORS locked down from environment
    cors_candidates = [
        orig.strip()
        for orig in f"{settings.ALLOWED_ORIGINS},{settings.CORS_ORIGINS}".split(",")
        if orig.strip() and orig.strip() != "*"
    ]
    if settings.ENVIRONMENT == "development":
        cors_origins = cors_candidates or [
            "http://localhost:3000",
            "http://localhost:8081",
            "http://127.0.0.1:8081",
            "http://10.0.2.2:8000",
            "http://localhost:19006",
            "https://artifex.org",
        ]
    else:
        cors_origins = cors_candidates or ["https://app.artifex.org", "https://artifex.org"]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        allow_headers=["*"],
    )

    # In-process & table-based Rate Limiter
    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(
        RateLimitMiddleware,
        requests_per_minute=settings.RATE_LIMIT_PER_MINUTE,
        auth_requests_per_minute=settings.AUTH_RATE_LIMIT_PER_MINUTE,
    )

    # Global Exception Handler returning {code, message, details}
    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        req_id = getattr(request.state, "request_id", None)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "code": "INTERNAL_SERVER_ERROR",
                "message": str(exc),
                "details": {"request_id": req_id} if req_id else None,
            },
        )

    # Rate limit exceeded handler
    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "code": "RATE_LIMIT_EXCEEDED",
                "message": f"Rate limit exceeded: {exc.detail}",
                "details": {"retry_after_seconds": 60},
            },
        )

    # Health check
    @app.get("/health", tags=["health"])
    @app.get("/api/v1/health", tags=["health"])
    async def health_check():
        return {
            "status": "healthy",
            "service": "artifex-api",
            "version": "1.0.0",
            "environment": settings.ENVIRONMENT,
            "integrations": {
                "sentry": settings.is_sentry_enabled,
                "posthog": settings.is_posthog_enabled,
                "razorpay": settings.is_razorpay_enabled,
            },
        }

    # Version check
    @app.get("/version", tags=["version"])
    @app.get("/api/v1/version", tags=["version"])
    async def version_check():
        return {
            "version": "1.0.0",
            "service": "artifex-api",
        }

    # Register Routers
    api_prefix = "/api/v1"
    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(ai.router, prefix=api_prefix)
    app.include_router(ai.router)  # Direct /ai/product-description, /ai/improve-description, /ai/health, etc.
    app.include_router(catalog.router, prefix=api_prefix)
    app.include_router(catalog.router, prefix="/v1")  # Direct /v1/catalog/draft
    app.include_router(rfq.router, prefix=api_prefix)
    app.include_router(cooperative.router, prefix=api_prefix)
    app.include_router(cooperative.router)  # Direct /cooperative/orders, /cooperative/artisan/...
    app.include_router(offers.router, prefix=api_prefix)
    app.include_router(offers.router)  # Direct /offers, /offers/buyer, /offers/artisan
    app.include_router(order.router, prefix=api_prefix)
    app.include_router(insight.router, prefix=api_prefix)
    app.include_router(image.router, prefix=api_prefix)
    app.include_router(image.router)  # Direct /v1/images/enhance and /v1/ai-jobs/{id}
    app.include_router(voice.router, prefix=api_prefix)
    app.include_router(voice.router)  # Direct /v1/voice/transcribe
    app.include_router(pricing.router, prefix=api_prefix)
    app.include_router(pricing.router)  # Direct /v1/pricing/...
    app.include_router(chat.router, prefix=api_prefix)
    app.include_router(shipping.router, prefix=api_prefix)
    app.include_router(reviews.router, prefix=api_prefix)
    app.include_router(admin.router, prefix=api_prefix)
    app.include_router(analytics.router, prefix=api_prefix)
    app.include_router(analytics.router)  # Direct /analytics/events
    app.include_router(insights.router, prefix=api_prefix)
    app.include_router(insights.router)  # Direct /v1/insights/...

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    cfg = get_settings()
    uvicorn.run("src.main:app", host=cfg.API_HOST, port=cfg.API_PORT, reload=True)
