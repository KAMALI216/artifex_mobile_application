"""
B2B Requests For Quotation (RFQ), Auto-Matching, Bidding, and Negotiation Router for Artifex.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status

from src.database import InsufficientStockError, MoqViolationError, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, require_role
from src.notifications import NotificationPayload, notification_service
from src.schemas.common import ApiResponse
from src.schemas.rfq import (
    BulkPricingTier,
    RfqAcceptQuoteResponse,
    RfqBidCreateRequest,
    RfqBidResponse,
    RfqCreateRequest,
    RfqNegotiationHelperResponse,
    RfqResponse,
)

router = APIRouter(prefix="/rfq", tags=["rfq"])


def _find_matching_artisans(category_id: str, spec: Dict[str, Any], limit: int = 5) -> List[str]:
    """
    Auto-matches artisans based on:
    1. Category capability
    2. Region match
    3. Similarity to catalog products
    """
    matching_artisans: List[str] = []
    target_region = spec.get("region") or spec.get("state")

    for pid, p in memory_db.products.items():
        if p.get("category_id") == category_id:
            aid = p.get("artisan_id")
            if aid and aid not in matching_artisans:
                # Check region if specified
                prof = memory_db.profiles.get(aid, {})
                if target_region:
                    if prof.get("state", "").lower() == str(target_region).lower():
                        matching_artisans.insert(0, aid)
                        continue
                matching_artisans.append(aid)

    # Fallback: check artisan profiles directly
    for aid, prof in memory_db.profiles.items():
        if prof.get("role") == "artisan" and aid not in matching_artisans:
            matching_artisans.append(aid)

    return matching_artisans[:limit]


@router.get("", response_model=ApiResponse[List[RfqResponse]])
async def list_rfqs(
    category_id: Optional[str] = None,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[RfqResponse]]:
    rfqs = list(memory_db.rfqs.values())
    results: List[RfqResponse] = []
    for r in rfqs:
        if category_id and r["category_id"] != category_id:
            continue
        # Count bids
        bids_count = sum(1 for b in memory_db.rfq_bids.values() if b["rfq_id"] == r["id"])
        buyer = memory_db.profiles.get(r["buyer_id"], {})
        cat = memory_db.categories.get(r["category_id"], {})
        results.append(
            RfqResponse(
                **r,
                buyer_name=buyer.get("name") or buyer.get("full_name", "Verified Buyer"),
                category_name=cat.get("name_en", "Craft Category"),
                bids_count=bids_count,
            )
        )
    return ApiResponse(data=results)


@router.post("", response_model=ApiResponse[RfqResponse], status_code=status.HTTP_201_CREATED)
async def create_rfq(
    req: RfqCreateRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[RfqResponse]:
    rfq_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    cat = memory_db.categories.get(req.category_id, {})

    # Auto-match artisans
    matched_artisans = _find_matching_artisans(req.category_id, req.spec)

    rfq_dict: Dict[str, Any] = {
        "id": rfq_id,
        "buyer_id": user.id,
        "category_id": req.category_id,
        "title": req.title,
        "description": req.description,
        "spec": req.spec,
        "target_quantity": req.target_quantity,
        "target_price_per_unit": req.target_price_per_unit,
        "delivery_deadline": req.delivery_deadline,
        "status": "open",
        "created_at": now,
        "matched_artisans_count": len(matched_artisans),
    }
    memory_db.rfqs[rfq_id] = rfq_dict

    # Notify matched artisans
    buyer_name = user.email.split("@")[0].title() if user.email else "Buyer"
    for artisan_id in matched_artisans:
        art_prof = memory_db.profiles.get(artisan_id, {})
        lang = art_prof.get("preferred_language", "hi")
        await notification_service.send(
            NotificationPayload(
                user_id=artisan_id,
                event_type="rfq_match",
                lang=lang,
                deep_link=f"artifex://rfq/{rfq_id}",
                metadata={
                    "title": req.title,
                    "qty": req.target_quantity,
                    "target_price": req.target_price_per_unit,
                    "rfq_id": rfq_id,
                },
            )
        )

    res_data = dict(rfq_dict)
    res_data["buyer_name"] = buyer_name
    res_data["category_name"] = cat.get("name_en", "Craft")
    res_data["bids_count"] = 0
    return ApiResponse(data=RfqResponse.model_validate(res_data))


@router.get("/{rfq_id}", response_model=ApiResponse[RfqResponse])
async def get_rfq(
    rfq_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[RfqResponse]:
    rfq = memory_db.rfqs.get(rfq_id)
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RFQ not found.")

    bids_count = sum(1 for b in memory_db.rfq_bids.values() if b["rfq_id"] == rfq_id)
    buyer = memory_db.profiles.get(rfq["buyer_id"], {})
    cat = memory_db.categories.get(rfq["category_id"], {})
    return ApiResponse(
        data=RfqResponse(
            **rfq,
            buyer_name=buyer.get("name") or buyer.get("full_name", "Verified Buyer"),
            category_name=cat.get("name_en", "Craft Category"),
            bids_count=bids_count,
        )
    )


@router.post("/{rfq_id}/bid", response_model=ApiResponse[RfqBidResponse], status_code=status.HTTP_201_CREATED)
@router.post("/{rfq_id}/quotes", response_model=ApiResponse[RfqBidResponse], status_code=status.HTTP_201_CREATED)
async def submit_rfq_bid(
    rfq_id: str,
    req: RfqBidCreateRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[RfqBidResponse]:
    rfq = memory_db.rfqs.get(rfq_id)
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RFQ not found.")

    bid_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    artisan_profile = memory_db.profiles.get(user.id, {})

    bid_dict: Dict[str, Any] = {
        "id": bid_id,
        "rfq_id": rfq_id,
        "artisan_id": user.id,
        "artisan_name": artisan_profile.get("name") or artisan_profile.get("full_name", "Artisan"),
        "product_id": req.product_id,
        "bid_price_per_unit": req.bid_price_per_unit,
        "estimated_lead_days": req.estimated_lead_days,
        "message": req.message,
        "voice_note_url": req.voice_note_url,
        "status": "submitted",
        "created_at": now,
    }
    memory_db.rfq_bids[bid_id] = bid_dict

    # Notify buyer of received quote
    buyer_prof = memory_db.profiles.get(rfq["buyer_id"], {})
    buyer_lang = buyer_prof.get("preferred_language", "en")
    await notification_service.send(
        NotificationPayload(
            user_id=rfq["buyer_id"],
            event_type="rfq_quote_received",
            lang=buyer_lang,
            deep_link=f"artifex://rfq/{rfq_id}/quotes",
            metadata={
                "title": rfq["title"],
                "price": req.bid_price_per_unit,
                "rfq_id": rfq_id,
                "bid_id": bid_id,
            },
        )
    )

    return ApiResponse(data=RfqBidResponse.model_validate(bid_dict))


@router.get("/{rfq_id}/bids", response_model=ApiResponse[List[RfqBidResponse]])
@router.get("/{rfq_id}/quotes", response_model=ApiResponse[List[RfqBidResponse]])
async def list_rfq_bids(
    rfq_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
) -> ApiResponse[List[RfqBidResponse]]:
    rfq = memory_db.rfqs.get(rfq_id)
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RFQ not found.")

    bids = [b for b in memory_db.rfq_bids.values() if b["rfq_id"] == rfq_id]

    if user.role == "artisan":
        bids = [b for b in bids if b["artisan_id"] == user.id]

    return ApiResponse(data=[RfqBidResponse(**b) for b in bids])


@router.post("/{rfq_id}/quotes/{bid_id}/accept", response_model=ApiResponse[RfqAcceptQuoteResponse])
async def accept_rfq_quote(
    rfq_id: str,
    bid_id: str,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[RfqAcceptQuoteResponse]:
    """
    Buyer accepts artisan quote -> transitions quote to accepted, RFQ to accepted,
    and creates confirmed order with inventory check.
    """
    rfq = memory_db.rfqs.get(rfq_id)
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RFQ not found.")

    if rfq["buyer_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    bid = memory_db.rfq_bids.get(bid_id)
    if not bid or bid["rfq_id"] != rfq_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quote not found.")

    # Mark quote accepted
    bid["status"] = "accepted"
    rfq["status"] = "accepted"

    # Create confirmed order
    order_id = str(uuid.uuid4())
    qty = rfq.get("target_quantity", 1)
    unit_price = bid["bid_price_per_unit"]
    total = round(unit_price * qty, 2)
    now = datetime.now(timezone.utc)

    order_dict: Dict[str, Any] = {
        "id": order_id,
        "buyer_id": user.id,
        "artisan_id": bid["artisan_id"],
        "rfq_id": rfq_id,
        "status": "enquiry",  # Created in enquiry, immediately transitioned to confirmed
        "total_amount": total,
        "subtotal": total,
        "shipping": 0.0,
        "escrow_status": "held",
        "shipping_status": "pending",
        "payment_status": "unpaid",
        "payment_method": "offline_invoice",
        "delivery_address": {"city": "Verified Delivery Address"},
        "items": [
            {
                "id": str(uuid.uuid4()),
                "product_id": bid.get("product_id") or "rfq-custom-product",
                "product_title": rfq["title"],
                "quantity": qty,
                "unit_price": unit_price,
                "subtotal": total,
            }
        ],
        "created_at": now,
        "updated_at": now,
    }
    memory_db.orders[order_id] = order_dict

    try:
        memory_db.transition_order(
            order_id=order_id,
            new_status="confirmed",
            actor_id=user.id,
            note=f"Order confirmed from accepted RFQ quote #{bid_id[:8]}",
        )
    except (InsufficientStockError, MoqViolationError) as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))

    # Notify artisan
    artisan_prof = memory_db.profiles.get(bid["artisan_id"], {})
    art_lang = artisan_prof.get("preferred_language", "hi")
    await notification_service.send(
        NotificationPayload(
            user_id=bid["artisan_id"],
            event_type="order_confirmed",
            lang=art_lang,
            deep_link=f"artifex://order/{order_id}",
            metadata={"order_id": order_id[:8], "total": total},
        )
    )

    return ApiResponse(
        data=RfqAcceptQuoteResponse(
            rfq_id=rfq_id,
            quote_id=bid_id,
            order_id=order_id,
            status="confirmed",
            message="Quote accepted and order confirmed",
        )
    )


@router.get("/{rfq_id}/negotiation-helper", response_model=ApiResponse[RfqNegotiationHelperResponse])
async def get_rfq_negotiation_helper(
    rfq_id: str,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[RfqNegotiationHelperResponse]:
    """
    Artisan Negotiation Helper:
    Pre-fills counter-offer suggestions from the pricing engine.
    GUARANTEE: Suggested price never drops below base_cost.
    Includes bulk pricing tiers.
    """
    rfq = memory_db.rfqs.get(rfq_id)
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="RFQ not found.")

    target_price = float(rfq.get("target_price_per_unit", 500.0))
    cat_id = rfq["category_id"]
    cat = memory_db.categories.get(cat_id, {})
    base_wage = float(cat.get("base_hourly_wage", 100.0))

    # Estimate artisan cost floor: 4 hours labor + materials
    base_cost_floor = round(base_wage * 4.0 + 250.0, 2)
    fair_market_price = round(base_cost_floor * 1.35, 2)

    # Suggestion logic: Never below base_cost_floor
    below_cost_warning = target_price < base_cost_floor
    if below_cost_warning:
        suggested_counter = max(round(base_cost_floor * 1.15, 2), fair_market_price)
        explanation = (
            f"Buyer's offer of ₹{target_price} is below your fair base cost of ₹{base_cost_floor}. "
            f"Recommended counter-offer is ₹{suggested_counter} to protect your living wage."
        )
    else:
        suggested_counter = round(max(target_price, base_cost_floor * 1.2), 2)
        explanation = (
            f"Buyer's offer of ₹{target_price} is sustainable. "
            f"Recommended counter-offer: ₹{suggested_counter}."
        )

    # Bulk discount tiers (never below base_cost)
    bulk_tiers = [
        BulkPricingTier(
            min_qty=1,
            max_qty=10,
            suggested_price=suggested_counter,
            discount_percent=0.0,
        ),
        BulkPricingTier(
            min_qty=11,
            max_qty=50,
            suggested_price=max(round(suggested_counter * 0.95, 2), base_cost_floor),
            discount_percent=5.0,
        ),
        BulkPricingTier(
            min_qty=51,
            max_qty=200,
            suggested_price=max(round(suggested_counter * 0.90, 2), base_cost_floor),
            discount_percent=10.0,
        ),
    ]

    return ApiResponse(
        data=RfqNegotiationHelperResponse(
            rfq_id=rfq_id,
            product_id=None,
            product_title=rfq["title"],
            buyer_target_price=target_price,
            base_cost_floor=base_cost_floor,
            fair_market_price=fair_market_price,
            suggested_counter_offer=suggested_counter,
            below_cost_warning=below_cost_warning,
            explanation=explanation,
            bulk_tiers=bulk_tiers,
        )
    )
