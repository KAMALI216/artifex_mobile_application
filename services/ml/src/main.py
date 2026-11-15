"""
Artifex ML Service Application Entrypoint.
"""

from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator, Dict, List, Optional

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from src.cache import ml_ttl_cache  # noqa: F401 (TTL caching export)
from src.config import get_ml_settings
from src.embeddings.clip_embedder import clip_embedder
from src.image.enhancer import enhance_product_image
from src.logging_config import setup_json_logging
from src.middleware.request_id import RequestIDMiddleware
from src.pricing.model import PricingResult, pricing_engine
from src.speech.transcriber import transcribe_voice_note
from src.speech.translator import translate_artisan_text
from src.worker import process_catalog_pipeline_job, worker

# Initialize structured JSON logging
setup_json_logging("artifex-ml")

# In-process rate limiter
limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])


# Request & Response Models
class EnhanceImageRequest(BaseModel):
    image_base64: Optional[str] = None
    target_fidelity_threshold: Optional[float] = None


class EnhanceImageResponse(BaseModel):
    passed: bool
    composite_score: float
    ssim: float
    color_distance: float
    edge_drift: float
    auto_reverted: bool
    model_name: str
    rejection_reason: Optional[str] = None


class TranscribeAudioRequest(BaseModel):
    language: str = Field(default="hi")
    audio_duration_seconds: Optional[float] = None


class TranscribeAudioResponse(BaseModel):
    raw_transcript: str
    english_translation: str
    confidence: float
    duration_seconds: float
    language: str
    model_name: str


class PricingRequest(BaseModel):
    material_cost: float
    labor_hours: float
    hourly_wage: float = 95.0
    complexity_factor: float = 1.2
    gi_tagged: bool = True
    craft_name: str = "Handicraft"


class EmbeddingRequest(BaseModel):
    text: Optional[str] = None
    image_base64: Optional[str] = None


class EmbeddingResponse(BaseModel):
    embedding: List[float]
    dimensions: int
    model_name: str


class ProcessDraftRequest(BaseModel):
    product_id: str
    category_id: str
    craft_type: str = "Handmade Craft"
    language: str = "hi"
    hours: float = 6.0
    material_cost: float = 250.0
    materials: List[str] = Field(default_factory=list)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    await worker.start()
    yield
    await worker.stop()


def create_ml_app() -> FastAPI:
    settings = get_ml_settings()

    # Sentry performance and error monitoring (Phase 10)
    if settings.SENTRY_DSN and settings.SENTRY_DSN.strip():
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
        title="Artifex ML & AI Pipeline Service",
        description="Fidelity-Guarded Image Enhancement, Indic Speech, and Explainable Pricing",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.limiter = limiter

    # Request-ID Middleware
    app.add_middleware(RequestIDMiddleware)

    # CORS from environment
    cors_str = f"{settings.ALLOWED_ORIGINS},{settings.CORS_ORIGINS}"
    cors_origins: List[str] = [
        orig.strip() for orig in cors_str.split(",") if orig.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # In-process Rate Limiter
    app.add_middleware(SlowAPIMiddleware)

    # Global Exception Handler returning {code, message, details}
    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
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
    async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={
                "code": "RATE_LIMIT_EXCEEDED",
                "message": f"Rate limit exceeded: {exc.detail}",
                "details": {"retry_after_seconds": 60},
            },
        )

    @app.get("/health", tags=["health"])
    @app.get("/api/v1/health", tags=["health"])
    async def health_check() -> Dict[str, Any]:
        return {
            "status": "healthy",
            "service": "artifex-ml",
            "version": "1.0.0",
            "device": settings.DEVICE,
            "has_cloud_llm": settings.has_cloud_llm,
        }

    @app.get("/version", tags=["version"])
    @app.get("/api/v1/version", tags=["version"])
    async def version_check() -> Dict[str, str]:
        return {
            "version": "1.0.0",
            "service": "artifex-ml",
        }

    @app.post("/api/v1/ml/enhance-image", response_model=EnhanceImageResponse)
    async def enhance_image(req: EnhanceImageRequest) -> EnhanceImageResponse:
        import base64

        import cv2
        import numpy as np

        if req.image_base64:
            image_bytes = base64.b64decode(req.image_base64)
        else:
            canvas = np.full((300, 300, 3), (120, 160, 200), dtype=np.uint8)
            cv2.circle(canvas, (150, 150), 60, (50, 80, 180), -1)
            _, encoded = cv2.imencode(".jpg", canvas)
            image_bytes = encoded.tobytes()

        _, report, reverted, model_name = enhance_product_image(
            image_bytes, target_fidelity_threshold=req.target_fidelity_threshold
        )

        return EnhanceImageResponse(
            passed=report.passed,
            composite_score=report.composite_score,
            ssim=report.ssim,
            color_distance=report.color_distance,
            edge_drift=report.edge_drift,
            auto_reverted=reverted,
            model_name=model_name,
            rejection_reason=report.rejection_reason,
        )

    @app.post("/api/v1/ml/transcribe-audio", response_model=TranscribeAudioResponse)
    async def transcribe_audio(req: TranscribeAudioRequest) -> TranscribeAudioResponse:
        dummy_audio = b"\x00" * 16000
        result = transcribe_voice_note(
            dummy_audio,
            language=req.language,
            audio_duration_seconds=req.audio_duration_seconds,
        )
        translation = translate_artisan_text(
            result.raw_transcript, source_language=req.language
        )

        return TranscribeAudioResponse(
            raw_transcript=result.raw_transcript,
            english_translation=translation.english_translation,
            confidence=result.confidence,
            duration_seconds=result.duration_seconds,
            language=result.language,
            model_name=result.model_name,
        )

    @app.post("/api/v1/ml/pricing-recommendation", response_model=PricingResult)
    async def recommend_pricing(req: PricingRequest) -> PricingResult:
        return pricing_engine.calculate_price(
            material_cost=req.material_cost,
            labor_hours=req.labor_hours,
            hourly_wage=req.hourly_wage,
            complexity_factor=req.complexity_factor,
            gi_tagged=req.gi_tagged,
            craft_name=req.craft_name,
        )

    @app.post("/api/v1/ml/generate-embedding", response_model=EmbeddingResponse)
    async def generate_embedding(req: EmbeddingRequest) -> EmbeddingResponse:
        text = req.text or "Traditional Indian handmade craft item"
        vec = clip_embedder.embed_text(text)
        return EmbeddingResponse(
            embedding=vec, dimensions=len(vec), model_name=clip_embedder.model_name
        )

    @app.post("/api/v1/ml/process-draft")
    async def process_draft(req: ProcessDraftRequest) -> Dict[str, Any]:
        result = await process_catalog_pipeline_job(req.model_dump())
        return {"success": True, "data": result}

    return app


app = create_ml_app()


if __name__ == "__main__":
    import uvicorn

    cfg = get_ml_settings()
    uvicorn.run("src.main:app", host=cfg.ML_HOST, port=cfg.ML_PORT, reload=True)
