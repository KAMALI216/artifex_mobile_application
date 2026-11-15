"""
Order, Milestone Escrow, and Line Item Schemas for Artifex.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class OrderItemRequest(BaseModel):
    product_id: str
    quantity: int = Field(..., ge=1)
    unit_price: float = Field(..., ge=0.0)


class OrderItemResponse(BaseModel):
    id: str
    product_id: str
    product_title: Optional[Any] = None
    quantity: int
    unit_price: float
    subtotal: float


class OrderCreateRequest(BaseModel):
    artisan_id: str
    items: List[OrderItemRequest]
    delivery_address: Dict[str, Any] = Field(default_factory=dict)
    rfq_id: Optional[str] = None
    idempotency_key: Optional[str] = None


class OrderTransitionRequest(BaseModel):
    new_status: str = Field(..., description="Target order_status: negotiation, confirmed, in_production, ready_to_ship, shipped, delivered, cancelled")
    note: Optional[str] = None
    tracking_no: Optional[str] = None
    carrier: Optional[str] = None
    photo_proof_url: Optional[str] = None


class OrderEventResponse(BaseModel):
    id: str
    order_id: str
    status: str
    note: Optional[str] = None
    actor_id: Optional[str] = None
    created_at: datetime


class OrderResponse(BaseModel):
    id: str
    buyer_id: str
    artisan_id: str
    rfq_id: Optional[str] = None
    status: str = "enquiry"
    total_amount: float
    escrow_status: str = "held"
    shipping_status: str = "pending"
    tracking_number: Optional[str] = None
    tracking_no: Optional[str] = None
    carrier: Optional[str] = None
    payment_status: str = "unpaid"
    payment_method: str = "offline_invoice"
    photo_proof_url: Optional[str] = None
    invoice_url: Optional[str] = None
    delivery_address: Dict[str, Any] = Field(default_factory=dict)
    items: List[OrderItemResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: Optional[datetime] = None


class OfflinePaymentConfirmRequest(BaseModel):
    payment_ref: Optional[str] = None
    note: Optional[str] = None
