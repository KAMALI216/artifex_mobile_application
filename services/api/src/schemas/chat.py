"""
Chat & Realtime Messaging Schemas for Artifex.
Supports two-way auto-translation, audio voice notes with ASR transcripts,
image attachments, read receipts, and user reporting/blocking.
"""

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class MessageCreateRequest(BaseModel):
    body: Optional[str] = None
    original_lang: str = "hi"
    audio_path: Optional[str] = None
    transcript: Optional[str] = None
    attachment_url: Optional[str] = None


class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    sender_id: str
    sender_name: Optional[str] = None
    body: Optional[str] = None
    original_lang: str = "en"
    translations: Dict[str, str] = Field(default_factory=dict)
    audio_path: Optional[str] = None
    transcript: Optional[str] = None
    attachment_url: Optional[str] = None
    read_at: Optional[datetime] = None
    created_at: datetime


class ConversationCreateRequest(BaseModel):
    artisan_id: str
    product_id: Optional[str] = None
    rfq_id: Optional[str] = None
    initial_message: Optional[str] = None
    initial_message_lang: str = "en"


class ConversationResponse(BaseModel):
    id: str
    buyer_id: str
    artisan_id: str
    buyer_name: Optional[str] = None
    artisan_name: Optional[str] = None
    product_id: Optional[str] = None
    product_title: Optional[Any] = None
    rfq_id: Optional[str] = None
    last_message: Optional[MessageResponse] = None
    unread_count: int = 0
    created_at: datetime


class UserReportRequest(BaseModel):
    reported_user_id: str
    reason: str = Field(..., description="inappropriate_content, harassment, non_delivery, counterfeit, other")
    details: Optional[str] = None


class UserReportResponse(BaseModel):
    id: str
    reporter_id: str
    reported_user_id: str
    reason: str
    details: Optional[str] = None
    status: str = "pending"
    created_at: datetime


class UserBlockRequest(BaseModel):
    user_id_to_block: str
