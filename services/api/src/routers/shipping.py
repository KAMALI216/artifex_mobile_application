"""
Shipping and Logistics Router for Artifex.
Features:
- Carrier label generation using CarrierAdapter (ManualCarrier, Delhivery, Shiprocket)
- Tracking query endpoint
- Signed HMAC-SHA256 webhook endpoint for status updates
"""

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from src.database import memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.schemas.common import ApiResponse
from src.schemas.shipping import CreateShipmentRequest
from src.shipping import (
    ShipmentResult,
    TrackingStatus,
    get_carrier_adapter,
    verify_shipping_signature,
)

router = APIRouter(prefix="/shipping", tags=["shipping"])


@router.post("/orders/{order_id}/create-label", response_model=ApiResponse[ShipmentResult])
async def create_shipment_label(
    order_id: str,
    req: CreateShipmentRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[ShipmentResult]:
    """Generates shipment tracking and shipping label via CarrierAdapter."""
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    carrier_adapter = get_carrier_adapter(req.carrier)
    pickup_addr = {"cluster": "Artisan Craft Cluster", "state": "India"}
    delivery_addr = order.get("delivery_address") or {"city": "India"}

    res = carrier_adapter.create_shipment(
        order_id=order_id,
        pickup_address=pickup_addr,
        delivery_address=delivery_addr,
        weight_kg=req.weight_kg,
    )

    # If artisan provided a custom tracking number, preserve it
    tracking_no = req.tracking_no or res.tracking_number

    # Update order with tracking details
    order["tracking_no"] = tracking_no
    order["tracking_number"] = tracking_no
    order["carrier"] = res.carrier
    order["updated_at"] = datetime.now(timezone.utc)

    # Transition order to ready_to_ship or shipped
    if order["status"] == "in_production":
        memory_db.transition_order(
            order_id=order_id,
            new_status="ready_to_ship",
            actor_id=user.id,
            note=f"Shipment label generated via {res.carrier} ({tracking_no})",
            tracking_no=tracking_no,
            carrier=res.carrier,
        )

    return ApiResponse(
        data=ShipmentResult(
            tracking_number=tracking_no,
            carrier=res.carrier,
            label_url=res.label_url,
            status=res.status,
            estimated_delivery=res.estimated_delivery,
        )
    )


@router.get("/track/{tracking_no}", response_model=ApiResponse[TrackingStatus])
async def track_shipment(
    tracking_no: str,
    carrier: Optional[str] = None,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[TrackingStatus]:
    """Queries tracking checkpoints from the carrier adapter."""
    adapter = get_carrier_adapter(carrier)
    tracking = adapter.track_shipment(tracking_no)
    return ApiResponse(data=tracking)


@router.post("/webhook", response_model=ApiResponse[Dict[str, Any]])
async def shipping_carrier_webhook(
    request: Request,
    x_shipping_signature: Optional[str] = Header(None, alias="X-Shipping-Signature"),
) -> ApiResponse[Dict[str, Any]]:
    """
    Signed webhook endpoint verifying HMAC-SHA256 signature in X-Shipping-Signature.
    Updates order state machine on delivery/checkpoint events.
    """
    raw_body = await request.body()

    # Validate HMAC signature
    is_valid = verify_shipping_signature(
        payload_bytes=raw_body,
        signature_header=x_shipping_signature,
    )
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Shipping-Signature.",
        )

    try:
        import json
        payload_json = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Malformed JSON.")

    tracking_no = payload_json.get("tracking_number")
    event = payload_json.get("event")
    order_id = payload_json.get("order_id")

    # Match order by order_id or tracking_no
    matched_order = None
    if order_id and order_id in memory_db.orders:
        matched_order = memory_db.orders[order_id]
    elif tracking_no:
        for o in memory_db.orders.values():
            if o.get("tracking_no") == tracking_no or o.get("tracking_number") == tracking_no:
                matched_order = o
                break

    if matched_order:
        target_status = None
        if event in ("shipment_delivered", "delivered"):
            target_status = "delivered"
        elif event in ("in_transit", "dispatched", "picked_up"):
            target_status = "shipped"

        if target_status and matched_order["status"] != target_status:
            try:
                memory_db.transition_order(
                    order_id=matched_order["id"],
                    new_status=target_status,
                    note=f"Webhook carrier event: {event}",
                    tracking_no=tracking_no,
                )
            except Exception:
                pass

    return ApiResponse(data={"received": True, "event": event, "order_updated": matched_order is not None})
