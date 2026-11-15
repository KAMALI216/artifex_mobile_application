"""
B2B RFQ (Request For Quotation) and Bidding Schemas for Artifex.
"""

from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class RfqCreateRequest(BaseModel):
    category_id: str
    title: str
    description: str = ""
    spec: Dict[str, Any] = Field(default_factory=dict)
    target_quantity: int = Field(default=1, ge=1)
    target_price_per_unit: float = Field(default=100.0, ge=1.0)
    delivery_deadline: date


class RfqBidCreateRequest(BaseModel):
    product_id: Optional[str] = None
    bid_price_per_unit: float = Field(..., ge=1.0)
    estimated_lead_days: int = Field(default=14, ge=1)
    message: Optional[str] = None
    voice_note_url: Optional[str] = None


class RfqBidResponse(BaseModel):
    id: str
    rfq_id: str
    artisan_id: str
    artisan_name: Optional[str] = None
    product_id: Optional[str] = None
    bid_price_per_unit: float
    estimated_lead_days: int
    message: Optional[str] = None
    voice_note_url: Optional[str] = None
    status: str = "submitted"
    created_at: datetime


class RfqResponse(BaseModel):
    id: str
    buyer_id: str
    buyer_name: Optional[str] = None
    category_id: str
    category_name: Optional[str] = None
    title: str
    description: str
    spec: Dict[str, Any] = Field(default_factory=dict)
    target_quantity: int
    target_price_per_unit: float
    delivery_deadline: date
    status: str
    bids_count: int = 0
    matched_artisans_count: int = 0
    created_at: datetime


class BulkPricingTier(BaseModel):
    min_qty: int
    max_qty: Optional[int] = None
    suggested_price: float
    discount_percent: float


class RfqNegotiationHelperResponse(BaseModel):
    rfq_id: str
    product_id: Optional[str] = None
    product_title: Optional[str] = None
    buyer_target_price: float
    base_cost_floor: float  # Absolute minimum fair cost (materials + labor)
    fair_market_price: float
    suggested_counter_offer: float
    below_cost_warning: bool
    explanation: str
    bulk_tiers: List[BulkPricingTier] = Field(default_factory=list)


class RfqAcceptQuoteResponse(BaseModel):
    rfq_id: str
    quote_id: str
    order_id: str
    status: str = "confirmed"
    message: str = "Quote accepted and order confirmed"
