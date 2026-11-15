"""
Auth, Profile and Informed Consent Schemas.
"""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class ProfileResponse(BaseModel):
    id: str
    role: str
    name: str
    phone: Optional[str] = None
    language_preference: str = "hi"
    craft_specialty: Optional[str] = None
    region: Optional[str] = None
    avatar_url: Optional[str] = None
    verified: bool = False
    created_at: datetime


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    language_preference: Optional[str] = None
    craft_specialty: Optional[str] = None
    region: Optional[str] = None
    avatar_url: Optional[str] = None


class ConsentRequest(BaseModel):
    consent_type: str = Field(default="ai_multimodal_processing")
    granted: bool = Field(..., description="Whether artisan granted explicit consent")
    language: str = Field(default="hi")
    device_info: Optional[str] = None


class ConsentResponse(BaseModel):
    id: str
    artisan_id: str
    consent_type: str
    granted: bool
    language: str
    created_at: datetime
