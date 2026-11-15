"""
AI Image Studio Enhancement & Job Tracking Router.
Handles POST /v1/images/enhance and GET /v1/ai-jobs/{id}.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse

router = APIRouter(tags=["image-studio"])


class ImageEnhanceOptions(BaseModel):
    background_style: str = Field(default="neutral_cream", description="neutral_cream, white, soft_gradient, keep_original")
    enable_super_res: bool = Field(default=True)
    max_delta_e: float = Field(default=8.0)
    min_edge_ssim: float = Field(default=0.85)
    min_clip_sim: float = Field(default=0.92)


class ImageEnhanceRequest(BaseModel):
    product_id: str
    image_id: str
    idempotency_key: Optional[str] = None
    options: Optional[ImageEnhanceOptions] = None


class ImageEnhanceResponse(BaseModel):
    job_id: str
    status: str
    product_id: str
    image_id: str
    created_at: str
    idempotency_key: Optional[str] = None


class AiJobResponse(BaseModel):
    id: str
    job_type: str
    status: str
    progress: int = 0
    payload: Dict[str, Any] = Field(default_factory=dict)
    result: Dict[str, Any] = Field(default_factory=dict)
    error_message: Optional[str] = None
    created_at: str
    updated_at: Optional[str] = None


@router.post(
    "/v1/images/enhance",
    response_model=ApiResponse[ImageEnhanceResponse],
    status_code=status.HTTP_202_ACCEPTED,
)
@router.post(
    "/images/enhance",
    response_model=ApiResponse[ImageEnhanceResponse],
    status_code=status.HTTP_202_ACCEPTED,
)
async def request_image_enhancement(
    req: ImageEnhanceRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[ImageEnhanceResponse]:
    """
    Submits a craft image for AI enhancement through the 9-step studio pipeline.
    Enqueues an ai_jobs row for the local worker to claim via claim_next_job.
    Supports idempotency_key to prevent duplicate enhancement processing.
    """
    idemp_key = req.idempotency_key or f"enhance_{req.product_id}_{req.image_id}"

    # 1. Check idempotency in memory_db
    for existing_id, job in memory_db.ai_jobs.items():
        if (
            job.get("payload", {}).get("idempotency_key") == idemp_key
            or job.get("input", {}).get("idempotency_key") == idemp_key
        ):
            return ApiResponse(
                data=ImageEnhanceResponse(
                    job_id=existing_id,
                    status=job.get("status", "queued"),
                    product_id=req.product_id,
                    image_id=req.image_id,
                    created_at=job.get("created_at", datetime.now(timezone.utc).isoformat()),
                    idempotency_key=idemp_key,
                )
            )

    job_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_id = user.id if user else "00000000-0000-0000-0000-000000000001"

    job_payload = {
        "product_id": req.product_id,
        "image_id": req.image_id,
        "idempotency_key": idemp_key,
        "options": req.options.model_dump() if req.options else {},
        "user_id": user_id,
    }

    job_record = {
        "id": job_id,
        "product_id": req.product_id,
        "job_type": "image_enhance",
        "type": "image_enhance",
        "status": "queued",
        "progress": 0,
        "payload": job_payload,
        "input": job_payload,
        "result": {},
        "output": {},
        "error_message": None,
        "created_at": now,
        "updated_at": now,
    }

    # 2. Insert into memory_db for testing and fallback
    memory_db.ai_jobs[job_id] = job_record

    # 3. Insert into Supabase if connected
    client = get_supabase_client()
    if client:
        try:
            client.table("ai_jobs").insert({
                "id": job_id,
                "user_id": user_id,
                "type": "image_enhance",
                "status": "queued",
                "input": job_payload,
            }).execute()
        except Exception:
            pass  # Retain in memory_db fallback

    return ApiResponse(
        data=ImageEnhanceResponse(
            job_id=job_id,
            status="queued",
            product_id=req.product_id,
            image_id=req.image_id,
            created_at=now,
            idempotency_key=idemp_key,
        )
    )


@router.get(
    "/v1/ai-jobs/{job_id}",
    response_model=ApiResponse[AiJobResponse],
)
@router.get(
    "/ai-jobs/{job_id}",
    response_model=ApiResponse[AiJobResponse],
)
async def get_ai_job_status(job_id: str) -> ApiResponse[AiJobResponse]:
    """
    Retrieves the status, progress, and enhancement metrics of an AI pipeline job.
    """
    # Check Supabase first
    client = get_supabase_client()
    if client:
        try:
            res = client.table("ai_jobs").select("*").eq("id", job_id).maybe_single().execute()
            if res.data:
                item = res.data
                return ApiResponse(
                    data=AiJobResponse(
                        id=str(item["id"]),
                        job_type=item.get("job_type", "image_enhance"),
                        status=item.get("status", "queued"),
                        progress=item.get("progress", 100 if item.get("status") == "succeeded" else 0),
                        payload=item.get("payload") or {},
                        result=item.get("result") or {},
                        error_message=item.get("error_message"),
                        created_at=item.get("created_at") or datetime.now(timezone.utc).isoformat(),
                        updated_at=item.get("updated_at"),
                    )
                )
        except Exception:
            pass

    # Fallback to memory_db
    job = memory_db.ai_jobs.get(job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"AI Job with ID '{job_id}' not found.",
        )

    return ApiResponse(
        data=AiJobResponse(
            id=job["id"],
            job_type=job.get("job_type", "image_enhance"),
            status=job.get("status", "queued"),
            progress=job.get("progress", 0),
            payload=job.get("payload", {}),
            result=job.get("result", {}),
            error_message=job.get("error_message"),
            created_at=job.get("created_at", datetime.now(timezone.utc).isoformat()),
            updated_at=job.get("updated_at"),
        )
    )
