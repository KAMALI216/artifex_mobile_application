"""
Admin Queue, Moderation, and Governance Schemas for Artifex (Phase 9).
"""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ArtisanVerificationActionRequest(BaseModel):
    action: str = Field(..., description="'approve' or 'reject'")
    notes: Optional[str] = None
    gi_certified: bool = True


class ProductModerationActionRequest(BaseModel):
    action: str = Field(..., description="'approve', 'reject', 'flag'")
    moderation_notes: Optional[str] = None


class UserReportActionRequest(BaseModel):
    action: str = Field(..., description="'resolve', 'dismiss', 'ban_user'")
    notes: Optional[str] = None


class CategoryCreateOrUpdateRequest(BaseModel):
    name_en: str
    name_hi: str
    gi_tagged: bool = False
    state_origin: str
    icon_name: str = "brush"
    base_hourly_wage: float = 90.0


class GlossaryTermRequest(BaseModel):
    term_key: str
    translations: Dict[str, str] = Field(default_factory=dict)
    notes: Optional[str] = None


class TranslationReviewActionRequest(BaseModel):
    action: str = Field(..., description="'approve' or 'reject'")
    corrected_text: Optional[str] = None


class FeatureFlagUpdateRequest(BaseModel):
    flags: Dict[str, bool]


class AuditLogEntryResponse(BaseModel):
    id: str
    actor_id: Optional[str] = None
    actor_name: Optional[str] = None
    action: str
    entity: str
    entity_id: Optional[str] = None
    diff: Optional[Dict[str, Any]] = None
    created_at: datetime


class UserDataExportResponse(BaseModel):
    export_timestamp: str
    user_id: str
    profile: Dict[str, Any]
    orders: List[Dict[str, Any]]
    products: List[Dict[str, Any]]
    messages: List[Dict[str, Any]]
    reviews: List[Dict[str, Any]]
    consent_history: List[Dict[str, Any]]
