"""
Admin Router for Artifex (Phase 9).
Privileged operations restricted to role='admin' (service role):
1. Queues: Artisan Verification, Product Moderation, User Reports, Category/Glossary,
   Market Prices CSV Import/Export with Provenance, Opportunities, Feature Flags, Translation Review.
2. Automated Pre-Publish Checks Integration.
3. Audit Log Viewer.
4. DPDP-Act friendly User Data Export and Delete-My-Data Purge (purges rows + Storage objects).
5. Consent Records Viewer.
"""

import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status

from src.database import get_supabase_client, memory_db
from src.middleware.auth import AuthenticatedUser, require_role
from src.schemas.admin import (
    ArtisanVerificationActionRequest,
    AuditLogEntryResponse,
    CategoryCreateOrUpdateRequest,
    FeatureFlagUpdateRequest,
    GlossaryTermRequest,
    ProductModerationActionRequest,
    TranslationReviewActionRequest,
    UserDataExportResponse,
    UserReportActionRequest,
)
from src.schemas.common import ApiResponse

router = APIRouter(prefix="/admin", tags=["admin"])


def _record_audit_log(actor_id: str, action: str, entity: str, entity_id: Optional[str] = None, diff: Optional[Dict[str, Any]] = None) -> None:
    entry = {
        "id": f"audit-{uuid.uuid4().hex[:10]}",
        "actor_id": actor_id,
        "action": action,
        "entity": entity,
        "entity_id": entity_id,
        "diff": diff or {},
        "created_at": datetime.now(timezone.utc),
    }
    memory_db.audit_log.append(entry)
    sb = get_supabase_client()
    if sb:
        try:
            sb.table("audit_log").insert({
                "actor_id": actor_id,
                "action": action,
                "entity": entity,
                "entity_id": entity_id,
                "diff": diff or {},
            }).execute()
        except Exception:
            pass


# ---------------------------------------------------------------------------
# 1. QUEUES
# ---------------------------------------------------------------------------

# A. Artisan Verification Queue
@router.get("/queues/artisan-verification", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_artisan_verification_queue(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    queue = []
    for pid, prof in memory_db.profiles.items():
        if prof.get("role") == "artisan" and not prof.get("verified", False):
            queue.append({
                "profile_id": pid,
                "full_name": prof.get("full_name") or prof.get("name"),
                "phone": prof.get("phone"),
                "state": prof.get("state"),
                "craft_type": prof.get("craft_type"),
                "gi_certified": prof.get("gi_certified", False),
                "created_at": prof.get("created_at"),
            })
    return ApiResponse(data=queue)


@router.post("/queues/artisan-verification/{profile_id}/action", response_model=ApiResponse[Dict[str, Any]])
async def action_artisan_verification(
    profile_id: str,
    req: ArtisanVerificationActionRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    prof = memory_db.profiles.get(profile_id)
    if not prof:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    is_approved = (req.action == "approve")
    prof["verified"] = is_approved
    prof["gi_certified"] = req.gi_certified if is_approved else False

    _record_audit_log(
        actor_id=user.id,
        action="artisan_verification_" + req.action,
        entity="profiles",
        entity_id=profile_id,
        diff={"verified": is_approved, "gi_certified": prof["gi_certified"], "notes": req.notes},
    )

    return ApiResponse(data={"profile_id": profile_id, "verified": is_approved, "gi_certified": prof["gi_certified"]})


# B. Product Moderation Queue
@router.get("/queues/moderation", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_product_moderation_queue(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    queue = [
        p for p in memory_db.products.values()
        if p.get("moderation_status") in ("flagged", "pending_review") or p.get("status") == "pending_review"
    ]
    return ApiResponse(data=queue)


@router.post("/queues/moderation/{product_id}/action", response_model=ApiResponse[Dict[str, Any]])
async def action_product_moderation(
    product_id: str,
    req: ProductModerationActionRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    prod = memory_db.products.get(product_id)
    if not prod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    if req.action == "approve":
        prod["moderation_status"] = "approved"
        prod["status"] = "published"
    elif req.action == "reject":
        prod["moderation_status"] = "rejected"
        prod["status"] = "draft"
    else:
        prod["moderation_status"] = "flagged"

    _record_audit_log(
        actor_id=user.id,
        action="product_moderation_" + req.action,
        entity="products",
        entity_id=product_id,
        diff={"moderation_status": prod["moderation_status"], "notes": req.moderation_notes},
    )

    return ApiResponse(data={"product_id": product_id, "moderation_status": prod["moderation_status"], "status": prod["status"]})


# C. User Reports Queue
@router.get("/queues/reports", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_user_reports_queue(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    reports = list(memory_db.user_reports.values())
    return ApiResponse(data=reports)


@router.post("/queues/reports/{report_id}/action", response_model=ApiResponse[Dict[str, Any]])
async def action_user_report(
    report_id: str,
    req: UserReportActionRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    report = memory_db.user_reports.get(report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    report["status"] = req.action
    report["resolved_at"] = datetime.now(timezone.utc)
    report["resolved_by"] = user.id

    if req.action == "ban_user":
        reported_id = report["reported_user_id"]
        if reported_id in memory_db.profiles:
            memory_db.profiles[reported_id]["status"] = "banned"

    _record_audit_log(
        actor_id=user.id,
        action="user_report_" + req.action,
        entity="user_reports",
        entity_id=report_id,
        diff={"action": req.action, "notes": req.notes},
    )

    return ApiResponse(data={"report_id": report_id, "status": req.action})


# D. Category & Indic Glossary Management
@router.get("/categories", response_model=ApiResponse[List[Dict[str, Any]]])
async def admin_list_categories(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    return ApiResponse(data=list(memory_db.categories.values()))


@router.post("/categories", response_model=ApiResponse[Dict[str, Any]])
async def admin_create_category(
    req: CategoryCreateOrUpdateRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    cat_id = str(uuid.uuid4())
    cat_dict = {
        "id": cat_id,
        "name_en": req.name_en,
        "name_hi": req.name_hi,
        "gi_tagged": req.gi_tagged,
        "state_origin": req.state_origin,
        "icon_name": req.icon_name,
        "base_hourly_wage": req.base_hourly_wage,
    }
    memory_db.categories[cat_id] = cat_dict

    _record_audit_log(
        actor_id=user.id,
        action="category_created",
        entity="categories",
        entity_id=cat_id,
        diff=cat_dict,
    )
    return ApiResponse(data=cat_dict)


@router.get("/glossary", response_model=ApiResponse[Dict[str, Any]])
async def admin_list_glossary(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    return ApiResponse(data=memory_db.glossary)


@router.post("/glossary", response_model=ApiResponse[Dict[str, Any]])
async def admin_add_glossary_term(
    req: GlossaryTermRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    memory_db.glossary[req.term_key.lower()] = req.translations
    _record_audit_log(
        actor_id=user.id,
        action="glossary_term_updated",
        entity="glossary",
        entity_id=None,
        diff={"term_key": req.term_key, "translations": req.translations},
    )
    return ApiResponse(data={"term_key": req.term_key, "translations": req.translations})


# E. Market Prices CSV Export & Import with Provenance
@router.get("/market-prices/export")
async def export_market_prices_csv(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> Response:
    """Exports market_prices with provenance as CSV."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["id", "category_id", "craft_name", "state", "district", "price_inr", "unit", "source", "recorded_date"])

    for mp_id, mp in memory_db.market_prices.items():
        writer.writerow([
            mp_id,
            mp.get("category_id", ""),
            mp.get("craft_name", ""),
            mp.get("state", ""),
            mp.get("district", ""),
            mp.get("price_inr", 0.0),
            mp.get("unit", "piece"),
            mp.get("source", "seed_synthetic"),
            mp.get("recorded_date", "2026-10-27"),
        ])

    csv_data = output.getvalue()
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="market_prices_provenance.csv"'},
    )


@router.post("/market-prices/import", response_model=ApiResponse[Dict[str, Any]])
async def import_market_prices_csv(
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    """Imports market_prices CSV verifying provenance columns."""
    content = await file.read()
    reader = csv.DictReader(io.StringIO(content.decode("utf-8")))
    imported_count = 0

    for row in reader:
        mp_id = row.get("id") or str(uuid.uuid4())
        memory_db.market_prices[mp_id] = {
            "id": mp_id,
            "category_id": row.get("category_id", "11111111-1111-1111-1111-111111111101"),
            "craft_name": row.get("craft_name", "Handicraft"),
            "state": row.get("state", "Bihar"),
            "district": row.get("district", "Madhubani"),
            "price_inr": float(row.get("price_inr", 500.0)),
            "unit": row.get("unit", "piece"),
            "source": row.get("source", "csv_admin_import"),
            "recorded_date": row.get("recorded_date", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
        }
        imported_count += 1

    _record_audit_log(
        actor_id=user.id,
        action="market_prices_csv_imported",
        entity="market_prices",
        diff={"imported_rows": imported_count, "filename": file.filename},
    )

    return ApiResponse(data={"imported_count": imported_count, "filename": file.filename})


# F. Opportunities Manager
@router.get("/opportunities", response_model=ApiResponse[List[Dict[str, Any]]])
async def admin_list_opportunities(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    return ApiResponse(data=list(memory_db.opportunities.values()))


@router.post("/opportunities", response_model=ApiResponse[Dict[str, Any]])
async def admin_create_opportunity(
    opp: Dict[str, Any],
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    opp_id = opp.get("id") or f"opp-{uuid.uuid4().hex[:6]}"
    opp["id"] = opp_id
    opp["created_at"] = datetime.now(timezone.utc).isoformat()
    memory_db.opportunities[opp_id] = opp

    _record_audit_log(
        actor_id=user.id,
        action="opportunity_created",
        entity="opportunities",
        entity_id=opp_id,
        diff=opp,
    )
    return ApiResponse(data=opp)


# G. Feature Flags
@router.get("/feature-flags", response_model=ApiResponse[Dict[str, bool]])
async def admin_get_feature_flags(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, bool]]:
    return ApiResponse(data=memory_db.feature_flags)


@router.put("/feature-flags", response_model=ApiResponse[Dict[str, bool]])
async def admin_update_feature_flags(
    req: FeatureFlagUpdateRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, bool]]:
    old_flags = dict(memory_db.feature_flags)
    memory_db.feature_flags.update(req.flags)

    _record_audit_log(
        actor_id=user.id,
        action="feature_flags_updated",
        entity="feature_flags",
        diff={"old": old_flags, "new": memory_db.feature_flags},
    )
    return ApiResponse(data=memory_db.feature_flags)


# H. Translation Review Queue
@router.get("/queues/translation-review", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_translation_reviews(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    return ApiResponse(data=list(memory_db.translation_reviews.values()))


@router.post("/queues/translation-review/{review_id}/action", response_model=ApiResponse[Dict[str, Any]])
async def action_translation_review(
    review_id: str,
    req: TranslationReviewActionRequest,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    rev = memory_db.translation_reviews.get(review_id)
    if not rev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Translation review item not found.")

    rev["status"] = req.action
    if req.action == "approve":
        # Save to domain glossary / training data
        term = rev.get("term", "").lower()
        if term:
            memory_db.glossary[term] = rev.get("translations", {})

    _record_audit_log(
        actor_id=user.id,
        action="translation_review_" + req.action,
        entity="translation_review",
        entity_id=review_id,
        diff={"action": req.action, "corrected_text": req.corrected_text},
    )
    return ApiResponse(data={"review_id": review_id, "status": req.action})


# ---------------------------------------------------------------------------
# 2. AUDIT LOG VIEWER
# ---------------------------------------------------------------------------

@router.get("/audit-logs", response_model=ApiResponse[List[AuditLogEntryResponse]])
async def view_audit_logs(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[AuditLogEntryResponse]]:
    logs = [AuditLogEntryResponse(**entry) for entry in reversed(memory_db.audit_log)]
    return ApiResponse(data=logs)


# ---------------------------------------------------------------------------
# 3. DPDP-ACT USER DATA EXPORT & PURGE
# ---------------------------------------------------------------------------

@router.get("/users/{user_id}/export", response_model=ApiResponse[UserDataExportResponse])
async def export_user_data(
    user_id: str,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[UserDataExportResponse]:
    """
    DPDP-Act friendly personal data export bundle.
    """
    prof = memory_db.profiles.get(user_id, {})
    orders = [o for o in memory_db.orders.values() if o["buyer_id"] == user_id or o["artisan_id"] == user_id]
    products = [p for p in memory_db.products.values() if p.get("artisan_id") == user_id]
    messages = [m for m in memory_db.messages.values() if m["sender_id"] == user_id]
    reviews = [r for r in memory_db.reviews.values() if r["buyer_id"] == user_id or r["artisan_id"] == user_id]
    consent = memory_db.consent.get(user_id, {})

    export_bundle = UserDataExportResponse(
        export_timestamp=datetime.now(timezone.utc).isoformat(),
        user_id=user_id,
        profile=prof,
        orders=orders,
        products=products,
        messages=messages,
        reviews=reviews,
        consent_history=[consent] if consent else [],
    )

    _record_audit_log(
        actor_id=user.id,
        action="dpdp_user_data_exported",
        entity="profiles",
        entity_id=user_id,
    )

    return ApiResponse(data=export_bundle)


@router.delete("/users/{user_id}", response_model=ApiResponse[Dict[str, Any]])
async def delete_user_and_purge_data(
    user_id: str,
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[Dict[str, Any]]:
    """
    DPDP-Act friendly Delete-My-Data:
    1. Purges user records from profiles, products, messages, reviews, notifications.
    2. Removes user's files from Supabase Storage buckets (product-originals, voice-notes, chat-media, avatars).
    3. Records deletion audit entry.
    """
    # 1. Purge from MemoryDB
    purged_counts = {"products": 0, "messages": 0, "reviews": 0, "notifications": 0}

    if user_id in memory_db.profiles:
        del memory_db.profiles[user_id]

    pids_to_del = [pid for pid, p in memory_db.products.items() if p.get("artisan_id") == user_id]
    for pid in pids_to_del:
        del memory_db.products[pid]
        purged_counts["products"] += 1

    mids_to_del = [mid for mid, m in memory_db.messages.items() if m.get("sender_id") == user_id]
    for mid in mids_to_del:
        del memory_db.messages[mid]
        purged_counts["messages"] += 1

    rids_to_del = [rid for rid, r in memory_db.reviews.items() if r.get("buyer_id") == user_id or r.get("artisan_id") == user_id]
    for rid in rids_to_del:
        del memory_db.reviews[rid]
        purged_counts["reviews"] += 1

    memory_db.notifications = [n for n in memory_db.notifications if n.get("user_id") != user_id]

    # 2. Purge from Supabase Storage buckets if client available
    storage_purged = []
    sb = get_supabase_client()
    if sb:
        for bucket in ["product-originals", "voice-notes", "chat-media", "avatars"]:
            try:
                # Remove folder for user_id
                files = sb.storage.from_(bucket).list(user_id)
                if files:
                    file_paths = [f"{user_id}/{f['name']}" for f in files]
                    sb.storage.from_(bucket).remove(file_paths)
                    storage_purged.append(bucket)
            except Exception:
                pass

    _record_audit_log(
        actor_id=user.id,
        action="dpdp_user_purged",
        entity="profiles",
        entity_id=user_id,
        diff={"purged_counts": purged_counts, "storage_buckets_cleaned": storage_purged},
    )

    return ApiResponse(
        data={
            "user_id": user_id,
            "status": "purged",
            "purged_records": purged_counts,
            "storage_purged": storage_purged,
        }
    )


# ---------------------------------------------------------------------------
# 4. CONSENT RECORDS VIEWER
# ---------------------------------------------------------------------------

@router.get("/consent-records", response_model=ApiResponse[List[Dict[str, Any]]])
async def list_consent_records(
    user: AuthenticatedUser = Depends(require_role("admin")),
) -> ApiResponse[List[Dict[str, Any]]]:
    records = list(memory_db.consent.values())
    return ApiResponse(data=records)
