"""
Reviews, Ratings, and Trust Badges Schemas for Artifex.
"""

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class ReviewCreateRequest(BaseModel):
    order_id: str
    rating: int = Field(..., ge=1, le=5)
    comment: Optional[str] = None


class ReviewResponse(BaseModel):
    id: str
    order_id: str
    buyer_id: str
    buyer_name: Optional[str] = None
    artisan_id: str
    rating: int
    comment: Optional[str] = None
    created_at: datetime


class ArtisanRatingSummary(BaseModel):
    artisan_id: str
    artisan_name: str
    avg_rating: float
    total_reviews: int
    trust_badges: List[str]
    recent_reviews: List[ReviewResponse] = Field(default_factory=list)
