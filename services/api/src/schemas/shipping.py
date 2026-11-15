"""
Shipping and Logistics Webhook Schemas for Artifex.
"""

from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class CreateShipmentRequest(BaseModel):
    order_id: str
    carrier: str = "manual"
    tracking_no: Optional[str] = None
    weight_kg: float = 1.0


class ShippingWebhookPayload(BaseModel):
    event: str  # e.g., 'shipment_delivered', 'in_transit', 'out_for_delivery'
    tracking_number: str
    carrier: str
    order_id: Optional[str] = None
    location: Optional[str] = None
    timestamp: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
