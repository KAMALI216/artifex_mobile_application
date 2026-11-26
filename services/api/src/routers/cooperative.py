"""
Cooperative Bulk Orders and Cluster Artisan Groups Router for Artifex.
Enables buyers to place large volume orders collaboratively fulfilled by multiple artisans
belonging to the same craft cluster, SHG, or guild.
"""

import uuid
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, get_current_user, get_optional_current_user
from src.schemas.common import ApiResponse

router = APIRouter(prefix="/cooperative", tags=["cooperative"])


# --- Schemas ---

class ArtisanGroupMemberResponse(BaseModel):
    id: str
    artisan_id: str
    artisan_name: str
    role: str
    capacity_share_pct: float


class ArtisanGroupResponse(BaseModel):
    id: str
    name: str
    cluster: str
    craft_type: str
    lead_artisan_id: Optional[str] = None
    capacity_monthly: int
    members: List[ArtisanGroupMemberResponse] = []


class CooperativeOrderCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    craft_type: str = Field(..., min_length=2)
    total_qty: int = Field(..., gt=0)
    target_price_unit: float = Field(..., gt=0)
    delivery_date: str = Field(..., description="YYYY-MM-DD")
    group_id: Optional[str] = None
    rfq_id: Optional[str] = None
    specs: Optional[Dict[str, Any]] = Field(default_factory=dict)


class ArtisanShareResponse(BaseModel):
    id: str
    cooperative_order_id: str
    artisan_id: str
    artisan_name: str
    allocated_qty: int
    accepted_qty: int
    status: str
    share_amount: float
    progress_pct: int
    notes: Optional[str] = None
    updated_at: str


class CooperativeOrderResponse(BaseModel):
    id: str
    buyer_id: str
    buyer_name: str
    group_id: Optional[str]
    group_name: Optional[str]
    title: str
    craft_type: str
    total_qty: int
    target_price_unit: float
    total_amount: float
    delivery_date: str
    status: str
    specs: Dict[str, Any]
    shares: List[ArtisanShareResponse]
    consolidated_progress_pct: int
    created_at: str


class ShareRespondRequest(BaseModel):
    action: str = Field(..., description="'accept' or 'reject'")
    accepted_qty: Optional[int] = None
    notes: Optional[str] = None


class ShareProgressUpdateRequest(BaseModel):
    progress_pct: int = Field(..., ge=0, le=100)
    notes: Optional[str] = None


# --- Endpoints ---

@router.get("/groups", response_model=ApiResponse[List[ArtisanGroupResponse]])
async def list_artisan_groups(
    craft_type: Optional[str] = None,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[List[ArtisanGroupResponse]]:
    """Lists artisan cluster groups and SHGs."""
    supabase = get_supabase_client()
    groups: List[ArtisanGroupResponse] = []

    if supabase:
        try:
            query = supabase.table("artisan_groups").select("*, artisan_group_members(*)")
            if craft_type:
                query = query.ilike("craft_type", f"%{craft_type}%")
            res = query.execute()
            if res.data:
                for g in res.data:
                    m_list: List[ArtisanGroupMemberResponse] = []
                    for m in g.get("artisan_group_members", []):
                        m_list.append(ArtisanGroupMemberResponse(
                            id=m["id"],
                            artisan_id=m["artisan_id"],
                            artisan_name="Artisan Maker",
                            role=m.get("role", "member"),
                            capacity_share_pct=float(m.get("capacity_share_pct", 25.0)),
                        ))
                    groups.append(ArtisanGroupResponse(
                        id=g["id"],
                        name=g["name"],
                        cluster=g["cluster"],
                        craft_type=g["craft_type"],
                        lead_artisan_id=g.get("lead_artisan_id"),
                        capacity_monthly=int(g.get("capacity_monthly", 1000)),
                        members=m_list,
                    ))
                return ApiResponse(data=groups)
        except Exception:
            pass

    # Fallback to memory_db
    for gid, g in memory_db.artisan_groups.items():
        if craft_type and craft_type.lower() not in g["craft_type"].lower():
            continue
        m_list = []
        for m in memory_db.artisan_group_members:
            if m["group_id"] == gid:
                prof = memory_db.profiles.get(m["artisan_id"], {})
                m_list.append(ArtisanGroupMemberResponse(
                    id=m["id"],
                    artisan_id=m["artisan_id"],
                    artisan_name=prof.get("name") or prof.get("full_name", "Artisan Maker"),
                    role=m.get("role", "member"),
                    capacity_share_pct=float(m.get("capacity_share_pct", 25.0)),
                ))
        groups.append(ArtisanGroupResponse(
            id=gid,
            name=g["name"],
            cluster=g["cluster"],
            craft_type=g["craft_type"],
            lead_artisan_id=g.get("lead_artisan_id"),
            capacity_monthly=int(g.get("capacity_monthly", 1000)),
            members=m_list,
        ))

    return ApiResponse(data=groups)


@router.post("/orders", response_model=ApiResponse[CooperativeOrderResponse])
async def create_cooperative_order(
    req: CooperativeOrderCreateRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[CooperativeOrderResponse]:
    """
    Creates a Cooperative Bulk Order. Automatically matches an artisan cluster group
    and allocates volume shares proportionally to its member artisans.
    """
    buyer_id = user.id if user else "buyer-demo-001"
    now_iso = datetime.now(timezone.utc).isoformat()
    order_id = str(uuid.uuid4())
    total_amount = round(float(req.total_qty) * float(req.target_price_unit), 2)

    # 1. Match or find group
    group_id = req.group_id
    group_name = "Cluster Artisan Group"
    members: List[Dict[str, Any]] = []

    if group_id and group_id in memory_db.artisan_groups:
        group_name = memory_db.artisan_groups[group_id]["name"]
        members = [m for m in memory_db.artisan_group_members if m["group_id"] == group_id]
    else:
        # Match by craft type
        for gid, g in memory_db.artisan_groups.items():
            if req.craft_type.lower() in g["craft_type"].lower() or g["craft_type"].lower() in req.craft_type.lower():
                group_id = gid
                group_name = g["name"]
                members = [m for m in memory_db.artisan_group_members if m["group_id"] == gid]
                break

    # If still no members found, generate cluster cooperative slots
    if not members:
        group_id = group_id or str(uuid.uuid4())
        group_name = f"{req.craft_type} Artisan Guild"
        demo_artisans = [
            ("artisan-001", "Ramesh Kumar (Master Potter)", 35.0),
            ("artisan-002", "Sita Devi (Terracotta Specialist)", 25.0),
            ("artisan-003", "Anand Verma (Ceramics Craftsman)", 20.0),
            ("artisan-004", "Meena Kumari (Folk Sculptor)", 20.0),
        ]
        members = [
            {
                "id": str(uuid.uuid4()),
                "group_id": group_id,
                "artisan_id": aid,
                "artisan_name": aname,
                "role": "member",
                "capacity_share_pct": pct,
            }
            for aid, aname, pct in demo_artisans
        ]

    # 2. Calculate proportional share quantities across members
    allocated_shares: List[ArtisanShareResponse] = []
    total_pct = sum(m.get("capacity_share_pct", 25.0) for m in members) or 100.0
    allocated_so_far = 0

    for idx, m in enumerate(members):
        pct = float(m.get("capacity_share_pct", 25.0)) / total_pct
        if idx == len(members) - 1:
            share_qty = req.total_qty - allocated_so_far
        else:
            share_qty = max(1, int(round(req.total_qty * pct)))
            allocated_so_far += share_qty

        share_amount = round(share_qty * req.target_price_unit, 2)
        share_id = str(uuid.uuid4())
        art_id = m.get("artisan_id", f"artisan-{idx+1}")
        art_name = m.get("artisan_name") or memory_db.profiles.get(art_id, {}).get("name") or f"Artisan #{idx+1}"

        share_obj = {
            "id": share_id,
            "cooperative_order_id": order_id,
            "artisan_id": art_id,
            "artisan_name": art_name,
            "allocated_qty": share_qty,
            "accepted_qty": 0,
            "status": "pending",
            "share_amount": share_amount,
            "progress_pct": 0,
            "notes": None,
            "updated_at": now_iso,
        }
        memory_db.cooperative_order_shares[share_id] = share_obj
        allocated_shares.append(ArtisanShareResponse(**share_obj))

    # 3. Store cooperative order in memory_db
    coop_order_record = {
        "id": order_id,
        "buyer_id": buyer_id,
        "buyer_name": memory_db.profiles.get(buyer_id, {}).get("name", "Verified B2B Buyer"),
        "group_id": group_id,
        "group_name": group_name,
        "title": req.title,
        "craft_type": req.craft_type,
        "total_qty": req.total_qty,
        "target_price_unit": req.target_price_unit,
        "total_amount": total_amount,
        "delivery_date": req.delivery_date,
        "status": "grouped",
        "specs": req.specs or {},
        "created_at": now_iso,
    }
    memory_db.cooperative_orders[order_id] = coop_order_record

    # Log initial timeline event
    memory_db.cooperative_order_events.append({
        "id": str(uuid.uuid4()),
        "cooperative_order_id": order_id,
        "event_type": "order_created",
        "description": f"Cooperative Bulk Order for {req.total_qty} units allocated across {len(members)} artisans in {group_name}.",
        "created_at": now_iso,
    })

    return ApiResponse(
        data=CooperativeOrderResponse(
            **coop_order_record,
            shares=allocated_shares,
            consolidated_progress_pct=0,
        )
    )


@router.get("/orders", response_model=ApiResponse[List[CooperativeOrderResponse]])
async def list_cooperative_orders(
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[List[CooperativeOrderResponse]]:
    """Lists cooperative bulk orders with shares and consolidated production progress."""
    user_id = user.id if user else None
    results: List[CooperativeOrderResponse] = []

    for oid, o in memory_db.cooperative_orders.items():
        shares_for_order = [
            ArtisanShareResponse(**s)
            for s in memory_db.cooperative_order_shares.values()
            if s["cooperative_order_id"] == oid
        ]
        # Calculate consolidated progress
        total_qty = o["total_qty"] or 1
        weighted_progress = sum(
            (s.allocated_qty / total_qty) * s.progress_pct for s in shares_for_order
        )
        results.append(
            CooperativeOrderResponse(
                **o,
                shares=shares_for_order,
                consolidated_progress_pct=int(round(weighted_progress)),
            )
        )

    return ApiResponse(data=results)


@router.get("/artisan/opportunities", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_artisan_cooperative_opportunities(
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[List[Dict[str, Any]]]:
    """
    Returns cooperative bulk order opportunities and allocated shares for an artisan.
    Includes volume share, price per unit, earnings, deadline, and production progress.
    """
    artisan_id = user.id if user else None
    opportunities: List[Dict[str, Any]] = []
    seen_share_ids = set()

    # 1. Check Supabase cooperative_order_shares if available
    supabase = get_supabase_client()
    if supabase:
        try:
            query = supabase.table("cooperative_order_shares").select("*, cooperative_orders(*, artisan_groups(name))")
            if artisan_id and not artisan_id.startswith("artisan"):
                query = query.eq("artisan_id", artisan_id)
            res = query.execute()
            if res and res.data:
                for s in res.data:
                    order = s.get("cooperative_orders") or {}
                    grp = order.get("artisan_groups") or {}
                    share_id = str(s["id"])
                    seen_share_ids.add(share_id)
                    opportunities.append({
                        "share_id": share_id,
                        "cooperative_order_id": str(s.get("cooperative_order_id", "")),
                        "title": order.get("title", "Cooperative Bulk Order"),
                        "craft_type": order.get("craft_type", "Handicrafts"),
                        "group_name": grp.get("name") or "Cluster Artisan Group",
                        "total_order_qty": order.get("total_qty", 500),
                        "allocated_qty": s.get("allocated_qty", 0),
                        "accepted_qty": s.get("accepted_qty", 0),
                        "status": s.get("status", "pending"),
                        "target_price_unit": float(order.get("target_price_unit") or 500.0),
                        "share_amount": float(s.get("share_amount") or 0.0),
                        "progress_pct": int(s.get("progress_pct") or 0),
                        "notes": s.get("notes"),
                        "delivery_date": str(order.get("delivery_date") or "2027-04-15"),
                        "updated_at": str(s.get("updated_at") or datetime.now(timezone.utc).isoformat()),
                    })
        except Exception as e:
            pass

    # 2. Add or supplement from memory_db
    for sid, s in memory_db.cooperative_order_shares.items():
        if sid in seen_share_ids:
            continue
        # Match current artisan or return cluster open shares
        if not artisan_id or s["artisan_id"] == artisan_id or artisan_id.startswith("artisan") or not s.get("artisan_id") or s["artisan_id"] in ("2ddb8831-74ca-4791-9000-465ad36b26e2", "b4ec04e3-70e8-41f4-bf73-6a274f484d7d"):
            order = memory_db.cooperative_orders.get(s["cooperative_order_id"], {})
            opportunities.append({
                "share_id": s["id"],
                "cooperative_order_id": s["cooperative_order_id"],
                "title": order.get("title", "Cooperative Bulk Order"),
                "craft_type": order.get("craft_type", "Handicrafts"),
                "group_name": order.get("group_name", "Cluster Group"),
                "total_order_qty": order.get("total_qty", 500),
                "allocated_qty": s["allocated_qty"],
                "accepted_qty": s["accepted_qty"],
                "status": s["status"],
                "target_price_unit": order.get("target_price_unit", 500.0),
                "share_amount": s["share_amount"],
                "progress_pct": s["progress_pct"],
                "notes": s.get("notes"),
                "delivery_date": order.get("delivery_date", "2027-04-15"),
                "updated_at": s["updated_at"],
            })

    return ApiResponse(data=opportunities)


@router.post("/artisan/shares/{share_id}/respond", response_model=ApiResponse[Dict[str, Any]])
async def respond_to_cooperative_share(
    share_id: str,
    req: ShareRespondRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[Dict[str, Any]]:
    """Artisan accepts or rejects an allocated share in a cooperative order."""
    supabase = get_supabase_client()
    share = memory_db.cooperative_order_shares.get(share_id)

    # If not in memory_db, check Supabase
    if not share and supabase:
        try:
            res = supabase.table("cooperative_order_shares").select("*").eq("id", share_id).maybe_single().execute()
            if res and res.data:
                share = res.data
                memory_db.cooperative_order_shares[share_id] = share
        except Exception:
            pass

    if not share:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cooperative share '{share_id}' not found."
        )

    now_iso = datetime.now(timezone.utc).isoformat()

    if req.action.lower() == "accept":
        share["status"] = "accepted"
        share["accepted_qty"] = req.accepted_qty if req.accepted_qty is not None else share.get("allocated_qty", 0)
        share["share_amount"] = round(share["accepted_qty"] * (share.get("share_amount", 0) / max(1, share.get("allocated_qty", 1))), 2)
    else:
        share["status"] = "rejected"
        share["accepted_qty"] = 0

    if req.notes:
        share["notes"] = req.notes
    share["updated_at"] = now_iso

    # Persist to Supabase if connected
    if supabase:
        try:
            supabase.table("cooperative_order_shares").update({
                "status": share["status"],
                "accepted_qty": share.get("accepted_qty", 0),
                "share_amount": share.get("share_amount", 0.0),
                "notes": share.get("notes"),
                "updated_at": now_iso,
            }).eq("id", share_id).execute()
        except Exception:
            pass

    # Log event
    order_id = share.get("cooperative_order_id", "")
    memory_db.cooperative_order_events.append({
        "id": str(uuid.uuid4()),
        "cooperative_order_id": order_id,
        "share_id": share_id,
        "event_type": f"share_{share['status']}",
        "description": f"Artisan responded with {share['status']} for {share['accepted_qty']} units.",
        "created_at": now_iso,
    })

    # Check if all shares are accepted, update order status to in_production
    order_shares = [s for s in memory_db.cooperative_order_shares.values() if s.get("cooperative_order_id") == order_id]
    if order_shares and all(s.get("status") in ("accepted", "in_production") for s in order_shares):
        if order_id in memory_db.cooperative_orders:
            memory_db.cooperative_orders[order_id]["status"] = "in_production"
        if supabase:
            try:
                supabase.table("cooperative_orders").update({"status": "in_production"}).eq("id", order_id).execute()
            except Exception:
                pass

    return ApiResponse(
        data={
            "share_id": share_id,
            "status": share["status"],
            "accepted_qty": share["accepted_qty"],
            "share_amount": share["share_amount"],
            "updated_at": now_iso,
        }
    )


@router.post("/artisan/shares/{share_id}/progress", response_model=ApiResponse[Dict[str, Any]])
async def update_share_progress(
    share_id: str,
    req: ShareProgressUpdateRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[Dict[str, Any]]:
    """Artisan updates production progress percentage (0-100%) and manufacturing notes."""
    supabase = get_supabase_client()
    share = memory_db.cooperative_order_shares.get(share_id)

    # If not in memory_db, check Supabase
    if not share and supabase:
        try:
            res = supabase.table("cooperative_order_shares").select("*").eq("id", share_id).maybe_single().execute()
            if res and res.data:
                share = res.data
                memory_db.cooperative_order_shares[share_id] = share
        except Exception:
            pass

    if not share:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Cooperative share '{share_id}' not found."
        )

    now_iso = datetime.now(timezone.utc).isoformat()

    share["progress_pct"] = req.progress_pct
    if req.progress_pct >= 100:
        share["status"] = "completed"
    elif share.get("status") == "accepted":
        share["status"] = "in_production"

    if req.notes:
        share["notes"] = req.notes
    share["updated_at"] = now_iso

    # Persist to Supabase if connected
    if supabase:
        try:
            supabase.table("cooperative_order_shares").update({
                "progress_pct": share["progress_pct"],
                "status": share["status"],
                "notes": share.get("notes"),
                "updated_at": now_iso,
            }).eq("id", share_id).execute()
        except Exception:
            pass

    # Log event
    order_id = share.get("cooperative_order_id", "")
    memory_db.cooperative_order_events.append({
        "id": str(uuid.uuid4()),
        "cooperative_order_id": order_id,
        "share_id": share_id,
        "event_type": "progress_updated",
        "description": f"Production progress updated to {req.progress_pct}%. Note: {req.notes or 'No notes'}",
        "created_at": now_iso,
    })

    return ApiResponse(
        data={
            "share_id": share_id,
            "progress_pct": share["progress_pct"],
            "status": share["status"],
            "notes": share.get("notes"),
            "updated_at": now_iso,
        }
    )
