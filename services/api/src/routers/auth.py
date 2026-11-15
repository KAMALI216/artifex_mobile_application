"""
Auth & Profile Router.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, cast

from fastapi import APIRouter, Depends, Request, status

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user
from src.schemas.auth import ConsentRequest, ConsentResponse, ProfileResponse, ProfileUpdateRequest
from src.schemas.common import ApiResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=ApiResponse[ProfileResponse])
async def get_my_profile(user: AuthenticatedUser = Depends(get_current_user)) -> ApiResponse[ProfileResponse]:
    # Check memory store first
    if user.id in memory_db.profiles:
        p = memory_db.profiles[user.id]
        return ApiResponse(data=ProfileResponse.model_validate(p))

    # Try Supabase if available
    client = get_supabase_client()
    if client:
        try:
            res = client.table("profiles").select("*").eq("id", user.id).execute()
            if res.data and isinstance(res.data[0], dict):
                profile_row = cast(dict[str, Any], res.data[0])
                memory_db.profiles[user.id] = profile_row
                return ApiResponse(data=ProfileResponse.model_validate(profile_row))
        except Exception:
            pass



    # Default profile synthesized from token
    default_profile: dict[str, Any] = {
        "id": user.id,
        "role": user.role,
        "name": user.name or (user.email.split("@")[0].replace(".", " ").title() if user.email else "Artifex Artisan"),
        "phone": user.phone,
        "language_preference": user.language,
        "craft_specialty": "Traditional Crafts",
        "region": "India",
        "avatar_url": None,
        "verified": True,
        "created_at": datetime.now(timezone.utc)
    }
    memory_db.profiles[user.id] = default_profile
    return ApiResponse(data=ProfileResponse.model_validate(default_profile))




@router.put("/profile", response_model=ApiResponse[ProfileResponse])
async def update_my_profile(
    req: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user)
) -> ApiResponse[ProfileResponse]:
    current = memory_db.profiles.get(user.id, {
        "id": user.id,
        "role": user.role,
        "name": "Artifex User",
        "phone": user.phone,
        "language_preference": user.language,
        "craft_specialty": None,
        "region": None,
        "avatar_url": None,
        "verified": False,
        "created_at": datetime.now(timezone.utc)
    })

    for field, val in req.model_dump(exclude_unset=True).items():
        current[field] = val

    memory_db.profiles[user.id] = current

    # Persist to Supabase if client available
    client = get_supabase_client()
    if client:
        try:
            client.table("profiles").upsert(current).execute()
        except Exception:
            pass

    return ApiResponse(data=ProfileResponse.model_validate(current))


@router.post("/consent", response_model=ApiResponse[ConsentResponse], status_code=status.HTTP_201_CREATED)
async def record_ai_consent(
    req: ConsentRequest,
    request: Request,
    user: AuthenticatedUser = Depends(get_current_user)
) -> ApiResponse[ConsentResponse]:
    consent_id = str(uuid.uuid4())
    client_ip = request.client.host if request.client else "127.0.0.1"

    record: dict[str, Any] = {
        "id": consent_id,
        "artisan_id": user.id,
        "consent_type": req.consent_type,
        "granted": req.granted,
        "language": req.language,
        "device_fingerprint": req.device_info,
        "ip_address": client_ip,
        "created_at": datetime.now(timezone.utc)
    }

    memory_db.consent[consent_id] = record

    client = get_supabase_client()
    if client:
        try:
            client.table("consent_records").insert(record).execute()  # type: ignore[arg-type]
        except Exception:
            pass

    return ApiResponse(data=ConsentResponse.model_validate(record))

