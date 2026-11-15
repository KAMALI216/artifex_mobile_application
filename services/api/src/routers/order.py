"""
Order, Milestone Escrow, State Machine, and Fulfillment Router for Artifex.
Enforces strict 409 Conflict on illegal lifecycle transitions, MOQ checks,
atomic inventory decrement, and audit trail logging.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status

from src.database import (
    IllegalTransitionError,
    InsufficientStockError,
    MoqViolationError,
    memory_db,
)
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.middleware.idempotency import IdempotencyManager, hash_payload
from src.notifications import NotificationPayload, notification_service
from src.payments import OfflineInvoiceProvider, ProformaInvoice
from src.schemas.common import ApiResponse
from src.schemas.order import (
    OfflinePaymentConfirmRequest,
    OrderCreateRequest,
    OrderEventResponse,
    OrderItemResponse,
    OrderResponse,
    OrderTransitionRequest,
)

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("", response_model=ApiResponse[List[OrderResponse]])
async def list_orders(
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[OrderResponse]]:
    orders = [
        o for o in memory_db.orders.values()
        if o["buyer_id"] == user.id or o["artisan_id"] == user.id or user.role == "admin"
    ]
    return ApiResponse(data=[OrderResponse(**o) for o in orders])


@router.post("", response_model=ApiResponse[OrderResponse], status_code=status.HTTP_201_CREATED)
async def create_order(
    req: OrderCreateRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
    idempotency_key_header: Optional[str] = Header(None, alias="Idempotency-Key"),
) -> ApiResponse[OrderResponse]:
    idemp_key = req.idempotency_key or idempotency_key_header
    payload_hash = hash_payload(req.model_dump(exclude={"idempotency_key"}))
    if idemp_key:
        cached = IdempotencyManager.check_and_lock(user.id, idemp_key, payload_hash)
        if cached:
            return ApiResponse(data=OrderResponse.model_validate(cached))

    order_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)

    items: List[OrderItemResponse] = []
    total = 0.0

    # Validate stock and MOQ before creating
    for it in req.items:
        p = memory_db.products.get(it.product_id)
        title = p["title"] if p else "Handmade Craft"
        if isinstance(title, dict):
            title = title.get("en") or title.get("hi") or "Handmade Craft"
        moq = (p.get("moq") or 1) if p else 1
        stock = (p.get("stock_qty") or 0) if p else 100

        if it.quantity < moq:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Order quantity {it.quantity} is below product MOQ of {moq}.",
            )
        if p and stock < it.quantity:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Insufficient inventory for product '{title}': requested {it.quantity}, available {stock}.",
            )

        subtotal = round(it.unit_price * it.quantity, 2)
        total += subtotal
        items.append(
            OrderItemResponse(
                id=str(uuid.uuid4()),
                product_id=it.product_id,
                product_title=title,
                quantity=it.quantity,
                unit_price=it.unit_price,
                subtotal=subtotal,
            )
        )

    order_dict: Dict[str, Any] = {
        "id": order_id,
        "buyer_id": user.id,
        "artisan_id": req.artisan_id,
        "rfq_id": req.rfq_id,
        "status": "confirmed",
        "total_amount": round(total, 2),
        "subtotal": round(total, 2),
        "shipping": 0.0,
        "escrow_status": "held",
        "shipping_status": "pending",
        "payment_status": "unpaid",
        "payment_method": "offline_invoice",
        "tracking_number": None,
        "tracking_no": None,
        "carrier": None,
        "delivery_address": req.delivery_address,
        "items": items,
        "created_at": now,
        "updated_at": now,
    }

    # Atomically decrement stock
    with memory_db.order_lock:
        for it in req.items:
            if it.product_id in memory_db.products:
                prod = memory_db.products[it.product_id]
                curr_stock = prod.get("stock_qty", 0)
                if curr_stock < it.quantity:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Insufficient stock for product {it.product_id}",
                    )
                prod["stock_qty"] -= it.quantity

    memory_db.orders[order_id] = order_dict

    # Record initial order_event
    memory_db.order_events.append({
        "id": f"evt-{uuid.uuid4().hex[:8]}",
        "order_id": order_id,
        "status": "confirmed",
        "note": "Order confirmed and inventory reserved",
        "actor_id": user.id,
        "created_at": now,
    })

    # Notify artisan
    artisan_prof = memory_db.profiles.get(req.artisan_id, {})
    art_lang = artisan_prof.get("preferred_language", "hi")
    await notification_service.send(
        NotificationPayload(
            user_id=req.artisan_id,
            event_type="order_confirmed",
            lang=art_lang,
            deep_link=f"artifex://order/{order_id}",
            metadata={"order_id": order_id[:8], "total": total},
        )
    )

    if idemp_key:
        serializable = dict(order_dict)
        serializable["created_at"] = now.isoformat()
        serializable["updated_at"] = now.isoformat()
        IdempotencyManager.record_completed(user.id, idemp_key, payload_hash, serializable)

    return ApiResponse(data=OrderResponse.model_validate(order_dict))


@router.get("/{order_id}", response_model=ApiResponse[OrderResponse])
async def get_order(
    order_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[OrderResponse]:
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["buyer_id"] != user.id and order["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    return ApiResponse(data=OrderResponse(**order))


@router.put("/{order_id}/transition", response_model=ApiResponse[OrderResponse])
async def transition_order(
    order_id: str,
    req: OrderTransitionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[OrderResponse]:
    """
    Enforces the order state machine:
    enquiry -> negotiation -> confirmed -> in_production -> ready_to_ship -> shipped -> delivered.
    Illegal transitions raise HTTP 409 Conflict.
    """
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["artisan_id"] != user.id and order["buyer_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    try:
        updated_order = memory_db.transition_order(
            order_id=order_id,
            new_status=req.new_status,
            actor_id=user.id,
            note=req.note,
            tracking_no=req.tracking_no,
            carrier=req.carrier,
            photo_proof_url=req.photo_proof_url,
        )
    except IllegalTransitionError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except (InsufficientStockError, MoqViolationError) as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))

    # Sync legacy fields for backwards compatibility
    if req.new_status in ("shipped", "delivered"):
        updated_order["shipping_status"] = req.new_status
    if req.new_status == "delivered":
        updated_order["escrow_status"] = "milestone_released"

    return ApiResponse(data=OrderResponse(**updated_order))


@router.put("/{order_id}/shipping", response_model=ApiResponse[OrderResponse])
async def update_shipping_status(
    order_id: str,
    status_str: str,
    tracking_number: str = "",
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[OrderResponse]:
    """Backwards compatible endpoint for updating shipping status."""
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    order["shipping_status"] = status_str
    if tracking_number:
        order["tracking_number"] = tracking_number
        order["tracking_no"] = tracking_number

    if status_str == "delivered":
        order["escrow_status"] = "milestone_released"
        order["status"] = "delivered"
    elif status_str == "shipped":
        order["status"] = "shipped"

    return ApiResponse(data=OrderResponse(**order))


@router.get("/{order_id}/events", response_model=ApiResponse[List[OrderEventResponse]])
async def get_order_events(
    order_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[OrderEventResponse]]:
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["buyer_id"] != user.id and order["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    events = [e for e in memory_db.order_events if e["order_id"] == order_id]
    return ApiResponse(data=[OrderEventResponse(**e) for e in events])


@router.get("/{order_id}/invoice", response_model=ApiResponse[ProformaInvoice])
async def get_order_proforma_invoice(
    order_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[ProformaInvoice]:
    """Generates bilingual proforma invoice with GST fields, artisan UPI/bank details."""
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    artisan = memory_db.profiles.get(order["artisan_id"], {})
    buyer = memory_db.profiles.get(order["buyer_id"], {})

    provider = OfflineInvoiceProvider()
    invoice = provider.create_invoice(order, artisan, buyer)
    return ApiResponse(data=invoice)


@router.post("/{order_id}/payment/confirm-offline", response_model=ApiResponse[OrderResponse])
async def confirm_offline_payment(
    order_id: str,
    req: OfflinePaymentConfirmRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[OrderResponse]:
    """Artisan or Admin marks proforma invoice as paid."""
    order = memory_db.orders.get(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    order["payment_status"] = "paid"
    order["updated_at"] = datetime.now(timezone.utc)

    # Record event
    memory_db.order_events.append({
        "id": f"evt-{uuid.uuid4().hex[:8]}",
        "order_id": order_id,
        "status": order["status"],
        "note": f"Offline payment confirmed (ref: {req.payment_ref or 'manual-ack'})",
        "actor_id": user.id,
        "created_at": datetime.now(timezone.utc),
    })

    return ApiResponse(data=OrderResponse(**order))
