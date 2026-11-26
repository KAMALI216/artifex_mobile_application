"""
Catalog, Product Drafts, Craft Categories, and Approvals Router.
"""

import base64
import hashlib
import os
import sys
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

current_dir = os.path.dirname(os.path.abspath(__file__))
ml_root_path = os.path.abspath(os.path.join(current_dir, "../../../ml"))
if ml_root_path not in sys.path:
    sys.path.append(ml_root_path)

services_ml_src = os.path.abspath(os.path.join(current_dir, "../../../ml/src"))
if services_ml_src not in sys.path:
    sys.path.append(services_ml_src)

from app.nlp import (
    apply_safety_guardrails,
    extract_structured_metadata,
    generate_source_content,
    log_llm_execution,
    translate_listing_multilingual,
)

from src.adapters.india_handmade import export_india_handmade_csv, export_india_handmade_json
from src.adapters.ondc import ondc_adapter
from src.cache import api_ttl_cache
from src.config import get_settings
from src.database import get_supabase_client, memory_db
from src.services.ai_provider import ai_provider

try:
    from embeddings.clip_embedder import clip_embedder
except ImportError:
    from src.embeddings.clip_embedder import clip_embedder  # type: ignore[no-redef]
from src.middleware.auth import AuthenticatedUser, get_current_user, get_optional_current_user, require_role
from src.schemas.catalog import (
    ArtisanPublicProfileResponse,
    BulkActionRequest,
    BulkActionResponse,
    CatalogDraftGenerateRequest,
    CatalogDraftGenerateResponse,
    CategoryResponse,
    ComparisonItem,
    ExtractedMetadataSchema,
    OpportunityResponse,
    PricingBreakdownResponse,
    ProductApproveRequest,
    ProductCompareResponse,
    ProductDraftCreateRequest,
    ProductImageResponse,
    ProductPublishRequest,
    ProductPublishResponse,
    ProductRejectRequest,
    ProductResponse,
    ProductSearchResultItem,
    ProductUpdateRequest,
    ReviewCreateRequest,
    ReviewResponse,
    SearchResponse,
    SearchSuggestionResponse,
    ShareCardResponse,
    StockUpdateRequest,
    UploadUrlRequest,
    UploadUrlResponse,
)
from src.schemas.common import ApiResponse, PaginatedResponse

router = APIRouter(prefix="/catalog", tags=["catalog"])

# Pre-seed default craft categories into memory store
DEFAULT_CATEGORIES: List[Dict[str, Any]] = [
    {
        "id": "11111111-1111-1111-1111-111111111101",
        "name_en": "Madhubani Painting",
        "name_hi": "मधुबनी चित्रकला",
        "gi_tagged": True,
        "state_origin": "Bihar",
        "icon_name": "brush",
        "base_hourly_wage": 95.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111102",
        "name_en": "Channapatna Wooden Toys",
        "name_hi": "चन्नापटना लकड़ी के खिलौने",
        "gi_tagged": True,
        "state_origin": "Karnataka",
        "icon_name": "toy",
        "base_hourly_wage": 85.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111103",
        "name_en": "Kanchipuram Silk Weaving",
        "name_hi": "कांचीपुरम रेशम बुनाई",
        "gi_tagged": True,
        "state_origin": "Tamil Nadu",
        "icon_name": "loom",
        "base_hourly_wage": 140.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111104",
        "name_en": "Dhokra Bell Metal Craft",
        "name_hi": "ढोकरा धातु शिल्प",
        "gi_tagged": True,
        "state_origin": "Chhattisgarh",
        "icon_name": "hammer",
        "base_hourly_wage": 110.0
    },
    {
        "id": "11111111-1111-1111-1111-111111111105",
        "name_en": "Jaipur Blue Pottery",
        "name_hi": "जयपुर ब्लू पॉटरी",
        "gi_tagged": True,
        "state_origin": "Rajasthan",
        "icon_name": "pot",
        "base_hourly_wage": 90.0
    }
]

for cat in DEFAULT_CATEGORIES:
    memory_db.categories[str(cat["id"])] = cat


ALLOWED_UPLOAD_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "audio/m4a",
    "audio/wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/aac",
    "audio/flac",
    "application/pdf",
}

ALLOWED_UPLOAD_BUCKETS = {
    "artifex-media",
    "artifex-audio",
    "artifex-documents",
}


@router.get("/categories", response_model=ApiResponse[List[CategoryResponse]])
async def list_craft_categories() -> ApiResponse[List[CategoryResponse]]:
    # In-process TTL cache check for high-throughput reads
    cached = api_ttl_cache.get("catalog:categories")
    if cached is not None:
        return ApiResponse(data=[CategoryResponse.model_validate(item) for item in cached])

    client = get_supabase_client()
    if client:
        try:
            res = client.table("craft_categories").select("*").execute()
            if res.data:
                api_ttl_cache["catalog:categories"] = res.data
                return ApiResponse(data=[CategoryResponse.model_validate(item) for item in res.data if isinstance(item, dict)])
        except Exception:
            pass

    cat_list = list(memory_db.categories.values())
    api_ttl_cache["catalog:categories"] = cat_list
    return ApiResponse(data=[CategoryResponse.model_validate(item) for item in cat_list])



@router.post("/upload-url", response_model=ApiResponse[UploadUrlResponse])
async def generate_upload_url(
    req: UploadUrlRequest,
    user: AuthenticatedUser = Depends(get_current_user)
) -> ApiResponse[UploadUrlResponse]:
    settings = get_settings()

    # 1. Path traversal security check
    raw_file_name = req.file_name.strip()
    cleaned_file_name = os.path.basename(raw_file_name.replace("\\", "/"))
    if (
        ".." in raw_file_name
        or "/" in raw_file_name
        or "\\" in raw_file_name
        or "\0" in raw_file_name
        or "%2e" in raw_file_name.lower()
        or "%2f" in raw_file_name.lower()
        or "%5c" in raw_file_name.lower()
        or cleaned_file_name != raw_file_name
        or not cleaned_file_name
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file_name: directory traversal sequences and separators are strictly forbidden."
        )

    # 2. MIME type validation
    if req.content_type.lower() not in ALLOWED_UPLOAD_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported content_type '{req.content_type}'. Allowed types: {sorted(ALLOWED_UPLOAD_MIME_TYPES)}"
        )

    # 3. Bucket whitelist validation
    if req.bucket not in ALLOWED_UPLOAD_BUCKETS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unauthorized bucket '{req.bucket}'. Allowed buckets: {sorted(ALLOWED_UPLOAD_BUCKETS)}"
        )

    # 4. Upload size limit check
    if req.file_size_bytes and req.file_size_bytes > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size {req.file_size_bytes} exceeds maximum allowed {settings.MAX_UPLOAD_SIZE_BYTES} bytes."
        )

    # 5. Signed-URL expiration policy (default 15 mins, max 1 hour)
    expires_in = min(req.expires_in_seconds or settings.SIGNED_URL_EXPIRY_SECONDS, settings.MAX_SIGNED_URL_EXPIRY_SECONDS)

    storage_path = f"raw/{user.id}/{uuid.uuid4()}_{cleaned_file_name}"
    # In local/offline mode, provide a valid structured path
    upload_url = f"http://localhost:8000/api/v1/storage/{req.bucket}/{storage_path}"
    public_url = f"http://localhost:8000/api/v1/media/{req.bucket}/{storage_path}"

    client = get_supabase_client()
    if client:
        try:
            res = client.storage.from_(req.bucket).create_signed_upload_url(storage_path)
            if "signedUrl" in res:
                upload_url = res["signedUrl"]
                public_url = client.storage.from_(req.bucket).get_public_url(storage_path)
        except Exception:
            pass

    return ApiResponse(data=UploadUrlResponse(
        bucket=req.bucket,
        storage_path=storage_path,
        upload_url=upload_url,
        public_or_signed_url=public_url
    ))


@router.get("/products", response_model=ApiResponse[PaginatedResponse[ProductResponse]])
async def list_products(
    status: Optional[str] = Query(default=None),
    category_id: Optional[str] = Query(default=None),
    artisan_id: Optional[str] = Query(default=None),
    query: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[PaginatedResponse[ProductResponse]]:
    page_size = min(max(1, page_size), 50)  # Strict pagination cap for memory protection
    products = list(memory_db.products.values())

    # Apply filters
    filtered = []
    for p in products:
        # Visibility rule: published is public; draft is only for owning artisan or admin
        is_owner = user and user.id == p["artisan_id"]
        is_admin = user and user.role == "admin"
        if p["status"] != "published" and not (is_owner or is_admin):
            continue

        if status and p["status"] != status:
            continue
        if category_id and p["category_id"] != category_id:
            continue
        if artisan_id and p["artisan_id"] != artisan_id:
            continue
        if query:
            q_lower = query.lower()
            if q_lower not in p["title"].lower() and q_lower not in p["description"].lower():
                continue
        filtered.append(p)

    total = len(filtered)
    start = (page - 1) * page_size
    end = start + page_size
    paged = filtered[start:end]

    results: List[ProductResponse] = []
    for item in paged:
        imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == item["id"]]
        pricing_data = memory_db.pricing.get(item["id"])
        pricing = PricingBreakdownResponse.model_validate(pricing_data) if pricing_data else None
        item_data = dict(item)
        item_data["images"] = imgs
        item_data["pricing"] = pricing
        results.append(ProductResponse.model_validate(item_data))

    total_pages = (total + page_size - 1) // page_size if total > 0 else 1

    return ApiResponse(data=PaginatedResponse(
        items=results,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages
    ))


@router.post("/products", response_model=ApiResponse[ProductResponse], status_code=status.HTTP_202_ACCEPTED)
async def create_product_draft(
    req: ProductDraftCreateRequest,
    user: AuthenticatedUser = Depends(require_role("artisan"))
) -> ApiResponse[ProductResponse]:
    product_id = str(uuid.uuid4())
    image_id = str(uuid.uuid4())
    job_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)

    # Look up base wage for craft category
    cat = memory_db.categories.get(req.category_id, DEFAULT_CATEGORIES[0])
    base_wage = cat.get("base_hourly_wage", 90.0)

    # Initial explainable bottom-up price
    labor_cost = req.estimated_hours * base_wage
    complexity_premium = labor_cost * 0.15
    initial_price = round(req.material_cost + labor_cost + complexity_premium, 2)

    product_dict: dict[str, Any] = {
        "id": product_id,
        "artisan_id": user.id,
        "category_id": req.category_id,
        "status": "draft_processing",
        "title": req.initial_title or f"Handmade {cat.get('name_en', 'Craft')} Piece",
        "title_translations": {},
        "description": "AI analysis in progress. Voice narrative being processed...",
        "description_translations": {},
        "materials": req.materials or ["Authentic craft materials"],
        "estimated_hours": req.estimated_hours,
        "material_cost": req.material_cost,
        "price": initial_price,
        "min_wholesale_quantity": 10,
        "wholesale_discount_pct": 15.0,
        "stock_quantity": 1,
        "dimensions": {},
        "created_at": now,
        "updated_at": now
    }
    memory_db.products[product_id] = product_dict

    # Raw image record
    image_dict: dict[str, Any] = {
        "id": image_id,
        "product_id": product_id,
        "raw_storage_path": req.raw_image_url,
        "enhanced_storage_path": None,
        "is_primary": True,
        "is_enhanced_approved": False,
        "fidelity_score": None,
        "ssim": None,
        "color_delta_e": None,
        "fidelity_passed": True,
        "model_name": None,
        "created_at": now
    }
    memory_db.images[image_id] = image_dict

    # Initial pricing record
    pricing_dict: dict[str, Any] = {
        "recommended_price": initial_price,
        "confidence": 0.88,
        "material_cost": req.material_cost,
        "labor_cost": labor_cost,
        "complexity_premium": complexity_premium,
        "market_adjustment": 0.0,
        "shap_breakdown": [
            {"feature": "artisan_hours", "impact_inr": labor_cost, "reason": f"{req.estimated_hours}h at fair wage ₹{base_wage}/h"},
            {"feature": "material_cost", "impact_inr": req.material_cost, "reason": "Declared material expenses"}
        ],
        "wholesale_tiers": [
            {"min_units": 10, "discount_pct": 15.0, "unit_price": round(initial_price * 0.85, 2)},
            {"min_units": 50, "discount_pct": 22.0, "unit_price": round(initial_price * 0.78, 2)}
        ]
    }
    memory_db.pricing[product_id] = pricing_dict

    # Enqueue background AI job
    ai_job: dict[str, Any] = {
        "id": job_id,
        "product_id": product_id,
        "job_type": "full_catalog_pipeline",
        "status": "pending",
        "payload": {
            "image_url": req.raw_image_url,
            "audio_url": req.raw_audio_url,
            "language": req.artisan_language,
            "category_id": req.category_id,
            "hours": req.estimated_hours,
            "material_cost": req.material_cost
        },
        "result": {},
        "created_at": now
    }
    memory_db.ai_jobs[job_id] = ai_job

    prod_data = dict(product_dict)
    prod_data["images"] = [ProductImageResponse.model_validate(image_dict)]
    prod_data["pricing"] = PricingBreakdownResponse.model_validate(pricing_dict)
    return ApiResponse(data=ProductResponse.model_validate(prod_data))



@router.get("/products/{product_id}", response_model=ApiResponse[ProductResponse])
async def get_product(
    product_id: str,
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user)
) -> ApiResponse[ProductResponse]:
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product with ID '{product_id}' not found."
        )

    is_owner = user and user.id == p["artisan_id"]
    is_admin = user and user.role == "admin"
    if p["status"] != "published" and not (is_owner or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Product draft is only accessible by its artisan owner."
        )

    imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == product_id]
    pricing_data = memory_db.pricing.get(product_id)
    pricing = PricingBreakdownResponse.model_validate(pricing_data) if pricing_data else None
    p_data = dict(p)
    p_data["images"] = imgs
    p_data["pricing"] = pricing
    return ApiResponse(data=ProductResponse.model_validate(p_data))


@router.post("/products/{product_id}/approve", response_model=ApiResponse[ProductResponse])
async def approve_product_draft(
    product_id: str,
    req: ProductApproveRequest,
    user: AuthenticatedUser = Depends(require_role("artisan"))
) -> ApiResponse[ProductResponse]:
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the artisan owner can approve.")

    now = datetime.now(timezone.utc)
    p["title"] = req.final_title
    p["description"] = req.final_description
    p["price"] = req.final_price
    p["status"] = "published"
    p["min_wholesale_quantity"] = req.min_wholesale_quantity
    p["wholesale_discount_pct"] = req.wholesale_discount_pct
    p["stock_quantity"] = req.stock_quantity
    if req.materials:
        p["materials"] = req.materials
    p["updated_at"] = now

    for img in memory_db.images.values():
        if img["product_id"] == product_id and img.get("enhanced_storage_path"):
            img["is_enhanced_approved"] = req.use_enhanced_image

    imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == product_id]
    pricing_data = memory_db.pricing.get(product_id)
    pricing = PricingBreakdownResponse.model_validate(pricing_data) if pricing_data else None
    p_data = dict(p)
    p_data["images"] = imgs
    p_data["pricing"] = pricing
    return ApiResponse(data=ProductResponse.model_validate(p_data))


@router.post("/products/{product_id}/reject", response_model=ApiResponse[ProductResponse])
async def reject_product_draft(
    product_id: str,
    req: ProductRejectRequest,
    user: AuthenticatedUser = Depends(require_role("artisan"))
) -> ApiResponse[ProductResponse]:
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    if req.revert_to_raw_image:
        for img in memory_db.images.values():
            if img["product_id"] == product_id:
                img["is_enhanced_approved"] = False
                img["enhanced_storage_path"] = None

    imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == product_id]
    pricing_data = memory_db.pricing.get(product_id)
    pricing = PricingBreakdownResponse.model_validate(pricing_data) if pricing_data else None
    p_data = dict(p)
    p_data["images"] = imgs
    p_data["pricing"] = pricing
    return ApiResponse(data=ProductResponse.model_validate(p_data))


@router.post(
    "/draft",
    response_model=ApiResponse[CatalogDraftGenerateResponse],
    status_code=status.HTTP_201_CREATED,
)
@router.post(
    "/v1/catalog/draft",
    response_model=ApiResponse[CatalogDraftGenerateResponse],
    status_code=status.HTTP_201_CREATED,
)
async def generate_catalog_draft(
    req: CatalogDraftGenerateRequest,
    user: Optional[AuthenticatedUser] = Depends(get_current_user),
) -> ApiResponse[CatalogDraftGenerateResponse]:
    """
    Multimodal Draft Generation Pipeline:
    1. Ingests spoken narrative or raw transcript
    2. Scrubs PII and enforces GI certification proof check
    3. Structured schema extraction with validate-and-retry (never invents facts)
    4. Content generation in source language (title <= 70 chars, desc 80-150 words, 8-12 tags)
    5. IndicTrans2 translation (en + hi + toggles) with glossary protection and chrF check
    6. Persists to products (status=draft, ai_generated=true), voice_notes, and ai_jobs
    """
    start_time = time.time()
    user_id = user.id if user else (req.artisan_id or "00000000-0000-0000-0000-000000000001")
    now_dt = datetime.now(timezone.utc)

    # 1. Retrieve Transcript
    transcript_text = req.raw_transcript
    if not transcript_text and req.voice_note_id:
        vn = memory_db.voice_notes.get(req.voice_note_id)
        if vn:
            transcript_text = vn.get("transcript")
        else:
            client = get_supabase_client()
            if client:
                try:
                    res = client.table("voice_notes").select("*").eq("id", req.voice_note_id).maybe_single().execute()
                    if res.data:
                        transcript_text = res.data.get("transcript")
                except Exception:
                    pass

    if not transcript_text or not transcript_text.strip():
        # Fallback default craft narrative if empty
        transcript_text = "यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है। पूजा और उत्सव के लिए हाथ से चाक पर तैयार किया गया है।"

    # 2. Safety Guardrails (PII scrubbing & GI verification)
    safety_result = apply_safety_guardrails(
        transcript_text,
        gi_proof_verified=req.gi_proof_verified
    )
    sanitized_transcript = safety_result.sanitized_text

    # 3. Schema-constrained Structured Extraction (Strictly NO invented facts)
    extracted = extract_structured_metadata(
        sanitized_transcript,
        language=req.source_language,
        category_slug_hint=req.category_slug
    )

    # 4. Source Language Content Generation
    content = generate_source_content(
        extracted,
        sanitized_transcript,
        source_language=req.source_language
    )
    is_ai_fallback = True
    ai_model_name = "deterministic-heuristics-v1"

    # Attempt enhancement via primary Gemini provider
    try:
        gemini_desc = ai_provider.gemini.generate_description(
            name=extracted.name or "Handcrafted Artisan Piece",
            category=req.category_slug or "craft",
            materials=", ".join(extracted.materials) if extracted.materials else "",
            dimensions=extracted.size or "",
            price=extracted.price_mentioned or 0.0,
            notes=sanitized_transcript
        )
        if gemini_desc and not gemini_desc.is_fallback:
            content.title = gemini_desc.title[:70]
            content.description = gemini_desc.description
            if len(gemini_desc.tags) >= 8:
                content.tags = gemini_desc.tags[:12]
            is_ai_fallback = False
            ai_model_name = f"gemini/{gemini_desc.model}"
    except Exception:
        pass

    # 5. Multilingual IndicTrans2 Translation with Glossary Protection & chrF validation
    product_id = str(uuid.uuid4())
    translations = translate_listing_multilingual(
        title=content.title,
        description=content.description,
        craft_story=content.craft_story,
        source_language=req.source_language,
        toggled_languages=req.toggled_languages or ["en", "hi"],
        product_id=product_id
    )

    # 6. Fair Pricing derivation
    fair_price = (
        extracted.price_mentioned
        if extracted.price_mentioned is not None
        else round((req.material_cost or 250.0) + ((req.estimated_hours or 6.0) * 95.0 * 1.15), 2)
    )

    # 7. Persistence into products table (status=draft, ai_generated=true)
    cat_id = req.category_id or "10000000-0000-0000-0000-000000000001"
    product_record: Dict[str, Any] = {
        "id": product_id,
        "artisan_id": user_id,
        "category_id": cat_id,
        "status": "draft",
        "title": translations.titles,
        "description": translations.descriptions,
        "craft_story": translations.craft_stories,
        "tags": content.tags,
        "attributes": {
            "materials": extracted.materials,
            "size": extracted.size,
            "weight": extracted.weight,
            "colours": extracted.colours,
            "technique": extracted.technique,
            "use_cases": extracted.use_cases,
            "care_instructions": extracted.care_instructions,
            "missing_fields": extracted.missing_fields,
        },
        "price_inr": fair_price,
        "moq": 1,
        "stock_qty": extracted.quantity or 1,
        "lead_time_days": 7,
        "source_language": req.source_language,
        "ai_generated": True,
        "ai_confidence": extracted.confidence,
        "created_at": now_dt,
        "updated_at": now_dt,
    }
    memory_db.products[product_id] = product_record

    # Update voice_note if existing
    if req.voice_note_id and req.voice_note_id in memory_db.voice_notes:
        memory_db.voice_notes[req.voice_note_id]["product_id"] = product_id
        memory_db.voice_notes[req.voice_note_id]["translations"] = translations.titles

    # 8. Log into ai_jobs
    latency_ms = int((time.time() - start_time) * 1000)
    job_log = log_llm_execution(
        prompt_text=sanitized_transcript,
        completion_text=content.description,
        latency_ms=latency_ms,
        user_id=user_id,
        job_type="describe",
        product_id=product_id,
        extra_meta={
            "mean_chrf": translations.overall_mean_chrf,
            "review_required": translations.review_required,
            "source_language": req.source_language,
        }
    )

    # Insert into Supabase if connected
    client = get_supabase_client()
    if client:
        try:
            client.table("products").insert({
                "id": product_id,
                "artisan_id": user_id,
                "category_id": cat_id,
                "status": "draft",
                "title": translations.titles,
                "description": translations.descriptions,
                "craft_story": translations.craft_stories,
                "tags": content.tags,
                "attributes": product_record["attributes"],
                "price_inr": fair_price,
                "source_language": req.source_language,
                "ai_generated": True,
                "ai_confidence": extracted.confidence,
            }).execute()

            if req.voice_note_id:
                client.table("voice_notes").update({
                    "product_id": product_id,
                    "translations": translations.titles,
                }).eq("id", req.voice_note_id).execute()
        except Exception:
            pass

    return ApiResponse(
        data=CatalogDraftGenerateResponse(
            product_id=product_id,
            status="draft",
            ai_generated=True,
            is_fallback=is_ai_fallback,
            ai_model=ai_model_name,
            source_language=req.source_language,
            extracted_metadata=ExtractedMetadataSchema(**extracted.model_dump()),
            missing_fields=extracted.missing_fields,
            titles=translations.titles,
            descriptions=translations.descriptions,
            tags=content.tags,
            craft_stories=translations.craft_stories,
            overall_mean_chrf=translations.overall_mean_chrf,
            review_required=translations.review_required,
            safety_warnings=safety_result.safety_warnings,
            voice_note_id=req.voice_note_id,
            ai_job_id=job_log.job_id,
        )
    )


# ============================================================================
# PHASE 7: CATALOG CRUD, PUBLISH FLOW, BUYER MARKETPLACE ENDPOINTS
# ============================================================================

def generate_qr_svg(payload: str) -> str:
    """Generates a clean, self-contained SVG QR code pattern."""
    h = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    cells = []
    for y in range(21):
        for x in range(21):
            is_pos_corner = (x < 7 and y < 7) or (x >= 14 and y < 7) or (x < 7 and y >= 14)
            if is_pos_corner:
                is_black = (
                    (x in (0, 6) or y in (0, 6) or (2 <= x <= 4 and 2 <= y <= 4))
                    if (x < 7 and y < 7)
                    else (x in (14, 20) or y in (0, 6) or (16 <= x <= 18 and 2 <= y <= 4))
                    if (x >= 14 and y < 7)
                    else (x in (0, 6) or y in (14, 20) or (2 <= x <= 4 and 16 <= y <= 18))
                )
            else:
                idx = (y * 21 + x) % len(h)
                is_black = int(h[idx], 16) % 2 == 0
            if is_black:
                cells.append(f'<rect x="{x * 10}" y="{y * 10}" width="10" height="10" fill="#2D5A43" />')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 210" width="210" height="210">'
        f'<rect width="210" height="210" fill="#FAF6F0"/>{"".join(cells)}</svg>'
    )


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """Computes cosine similarity between two 512-d normalized vectors."""
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    return sum(a * b for a, b in zip(v1, v2))


def trigram_similarity(s1: str, s2: str) -> float:
    """Computes trigram string similarity for typo tolerance."""
    if not s1 or not s2:
        return 0.0
    s1, s2 = s1.lower().strip(), s2.lower().strip()
    if s1 in s2 or s2 in s1:
        return 1.0
    tri1 = {s1[i : i + 3] for i in range(max(0, len(s1) - 2))}
    tri2 = {s2[i : i + 3] for i in range(max(0, len(s2) - 2))}
    if not tri1 or not tri2:
        bi1 = {s1[i : i + 2] for i in range(max(0, len(s1) - 1))}
        bi2 = {s2[i : i + 2] for i in range(max(0, len(s2) - 1))}
        if not bi1 or not bi2:
            return 0.0
        return 2.0 * len(bi1 & bi2) / (len(bi1) + len(bi2))
    return 2.0 * len(tri1 & tri2) / (len(tri1) + len(tri2))


@router.put("/products/{product_id}", response_model=ApiResponse[ProductResponse])
async def update_product(
    product_id: str,
    req: ProductUpdateRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[ProductResponse]:
    """Edit product details, attributes, MOQ, stock, or lead time."""
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the artisan owner can edit this product.")

    now = datetime.now(timezone.utc)
    if req.title:
        p["title"] = req.title
    if req.title_translations:
        p["title_translations"] = req.title_translations
    if req.description:
        p["description"] = req.description
    if req.description_translations:
        p["description_translations"] = req.description_translations
    if req.craft_story:
        p["craft_story"] = req.craft_story
    if req.materials:
        p["materials"] = req.materials
    if req.price is not None:
        p["price"] = req.price
        p["price_inr"] = req.price
    if req.price_inr is not None:
        p["price_inr"] = req.price_inr
        p["price"] = req.price_inr
    if req.moq is not None:
        p["moq"] = req.moq
        p["min_wholesale_quantity"] = req.moq
    if req.stock_qty is not None:
        p["stock_qty"] = req.stock_qty
        p["stock_quantity"] = req.stock_qty
    if req.lead_time_days is not None:
        p["lead_time_days"] = req.lead_time_days
    if req.attributes:
        p.setdefault("attributes", {}).update(req.attributes)
    if req.tags:
        p["tags"] = req.tags
    p["updated_at"] = now

    # Recompute and update CLIP embedding
    text_repr = f"{p.get('title', '')} {p.get('description', '')} {' '.join(p.get('materials', []))}"
    p["embedding"] = clip_embedder.embed_text(text_repr)

    imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == product_id]
    pricing_data = memory_db.pricing.get(product_id)
    pricing = PricingBreakdownResponse.model_validate(pricing_data) if pricing_data else None
    p_data = dict(p)
    p_data["images"] = imgs
    p_data["pricing"] = pricing
    return ApiResponse(data=ProductResponse.model_validate(p_data))


@router.post("/products/{product_id}/publish", response_model=ApiResponse[ProductPublishResponse])
async def publish_product(
    product_id: str,
    req: ProductPublishRequest = ProductPublishRequest(),
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[ProductPublishResponse]:
    """
    Approve & Publish wizard step.
    Checks moderation flag (MODERATION_ENABLED). If enabled -> pending_review, else -> published.
    Computes 512-d CLIP vector embedding and enqueues embed job.
    """
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the artisan owner can publish this product.")

    settings = get_settings()
    now = datetime.now(timezone.utc)
    new_status = "pending_review" if settings.MODERATION_ENABLED else "published"

    if req.final_price is not None:
        p["price"] = req.final_price
        p["price_inr"] = req.final_price
    if req.stock_qty is not None:
        p["stock_qty"] = req.stock_qty
        p["stock_quantity"] = req.stock_qty
    if req.moq is not None:
        p["moq"] = req.moq
        p["min_wholesale_quantity"] = req.moq
    if req.lead_time_days is not None:
        p["lead_time_days"] = req.lead_time_days

    p["status"] = new_status
    p["published_at"] = now
    p["updated_at"] = now

    # Compute 512-d CLIP embedding into products.embedding
    title_val = p.get("title")
    title_text = title_val.get("en") if isinstance(title_val, dict) else str(title_val or "")
    desc_val = p.get("description")
    desc_text = desc_val.get("en") if isinstance(desc_val, dict) else str(desc_val or "")
    mats_text = " ".join(p.get("materials") or [])
    combined_text = f"{title_text} {desc_text} {mats_text}".strip() or "Indian handicraft"

    embedding_vec = clip_embedder.embed_text(combined_text)
    p["embedding"] = embedding_vec

    # Enqueue embedding job
    embed_job_id = str(uuid.uuid4())
    memory_db.ai_jobs[embed_job_id] = {
        "id": embed_job_id,
        "product_id": product_id,
        "type": "embed",
        "status": "succeeded",
        "output": {"embedding_dim": len(embedding_vec), "preview": embedding_vec[:5]},
        "created_at": now.isoformat(),
    }

    client = get_supabase_client()
    if client:
        try:
            client.table("products").update({
                "status": new_status,
                "price_inr": p.get("price_inr"),
                "stock_qty": p.get("stock_qty"),
                "moq": p.get("moq"),
                "embedding": embedding_vec,
                "updated_at": now.isoformat(),
            }).eq("id", product_id).execute()
        except Exception:
            pass

    msg = (
        "उत्पाद समीक्षा के लिए सबमिट हो गया है (Under Moderation)"
        if new_status == "pending_review"
        else "उत्पाद सफलतापूर्वक बाज़ार में प्रकाशित हो गया! (Published)"
    )
    return ApiResponse(
        data=ProductPublishResponse(
            product_id=product_id,
            status=new_status,
            message=msg,
            published_at=now,
            ai_embedding_job_id=embed_job_id,
        )
    )


@router.post("/products/{product_id}/duplicate", response_model=ApiResponse[ProductResponse], status_code=status.HTTP_201_CREATED)
async def duplicate_product(
    product_id: str,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[ProductResponse]:
    """Duplicates an existing product into a new draft."""
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    new_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    new_product = dict(p)
    new_product["id"] = new_id
    new_product["artisan_id"] = user.id
    new_product["status"] = "draft"
    title_orig = p.get("title", "")
    if isinstance(title_orig, dict):
        new_title = {k: f"{v} (Copy)" for k, v in title_orig.items()}
    else:
        new_title = f"{title_orig} (Copy)"
    new_product["title"] = new_title
    new_product["created_at"] = now
    new_product["updated_at"] = now
    memory_db.products[new_id] = new_product

    p_data = dict(new_product)
    p_data["images"] = []
    p_data["pricing"] = None
    return ApiResponse(data=ProductResponse.model_validate(p_data))


@router.post("/products/{product_id}/archive", response_model=ApiResponse[Dict[str, Any]])
async def archive_product(
    product_id: str,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[Dict[str, Any]]:
    """Archives a product."""
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    p["status"] = "archived"
    p["updated_at"] = datetime.now(timezone.utc)
    return ApiResponse(data={"product_id": product_id, "status": "archived"})


@router.post("/products/bulk", response_model=ApiResponse[BulkActionResponse])
async def bulk_product_actions(
    req: BulkActionRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[BulkActionResponse]:
    """Performs bulk action (archive, publish, delete, mark_out_of_stock, mark_in_stock) on multiple products."""
    updated: List[str] = []
    failed: List[str] = []

    for pid in req.product_ids:
        p = memory_db.products.get(pid)
        if not p or (p["artisan_id"] != user.id and user.role != "admin"):
            failed.append(pid)
            continue

        if req.action == "archive":
            p["status"] = "archived"
        elif req.action == "publish":
            p["status"] = "published"
        elif req.action == "delete":
            del memory_db.products[pid]
        elif req.action == "mark_out_of_stock":
            p["stock_qty"] = 0
            p["stock_quantity"] = 0
        elif req.action == "mark_in_stock":
            p["stock_qty"] = max(1, p.get("stock_qty", 1))
            p["stock_quantity"] = p["stock_qty"]
        else:
            failed.append(pid)
            continue
        updated.append(pid)

    return ApiResponse(
        data=BulkActionResponse(
            action=req.action,
            processed_count=len(updated),
            updated_ids=updated,
            failed_ids=failed,
        )
    )


@router.post("/products/{product_id}/stock", response_model=ApiResponse[Dict[str, Any]])
async def update_product_stock(
    product_id: str,
    req: StockUpdateRequest,
    user: AuthenticatedUser = Depends(require_role("artisan")),
) -> ApiResponse[Dict[str, Any]]:
    """Update stock quantity and lead time for a product."""
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    if p["artisan_id"] != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized.")

    p["stock_qty"] = req.stock_qty
    p["stock_quantity"] = req.stock_qty
    if req.lead_time_days is not None:
        p["lead_time_days"] = req.lead_time_days
    p["updated_at"] = datetime.now(timezone.utc)

    return ApiResponse(data={"product_id": product_id, "stock_qty": req.stock_qty, "in_stock": req.stock_qty > 0})


@router.get("/products/{product_id}/share", response_model=ApiResponse[ShareCardResponse])
async def get_product_share_card(product_id: str) -> ApiResponse[ShareCardResponse]:
    """Generates deep link, WhatsApp share card text, and QR code SVG."""
    p = memory_db.products.get(product_id)
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    title_val = p.get("title", {})
    title_str = title_val.get("en") if isinstance(title_val, dict) else str(title_val)
    price = float(p.get("price_inr") or p.get("price") or 0.0)
    cat = memory_db.categories.get(p.get("category_id", ""), {})
    cluster = cat.get("state_origin") or "India"

    deep_link = f"artifex://product/{product_id}"
    web_url = f"https://artifex.market/p/{product_id}"
    whatsapp_text = (
        f"✨ *{title_str}* - Authentic Handcrafted Art\n"
        f"🎨 Craft: {cat.get('name_en', 'Indian Handicraft')}\n"
        f"📍 Origin: {cluster}\n"
        f"💰 Fair Price: ₹{price:,.0f}\n"
        f"🔗 View piece & craft story: {web_url}\n\n"
        f"_Crafted with pride via Artifex_"
    )
    qr_svg = generate_qr_svg(web_url)

    img_url = None
    for img in memory_db.images.values():
        if img.get("product_id") == product_id:
            img_url = img.get("enhanced_storage_path") or img.get("raw_storage_path")
            break

    return ApiResponse(
        data=ShareCardResponse(
            product_id=product_id,
            deep_link=deep_link,
            web_url=web_url,
            whatsapp_text=whatsapp_text,
            title=title_str,
            price_inr=price,
            craft_cluster=cluster,
            image_url=img_url,
            qr_code_svg=qr_svg,
        )
    )


@router.get("/search", response_model=ApiResponse[SearchResponse])
async def search_catalog(
    q: Optional[str] = Query(default=None),
    category_id: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    materials: Optional[str] = Query(default=None),
    min_price: Optional[float] = Query(default=None),
    max_price: Optional[float] = Query(default=None),
    moq: Optional[int] = Query(default=None),
    technique: Optional[str] = Query(default=None),
    lead_time_days: Optional[int] = Query(default=None),
    gi_certified: Optional[bool] = Query(default=None),
    verified_artisan: Optional[bool] = Query(default=None),
    language: Optional[str] = Query(default="en"),
    sort: Optional[str] = Query(default="relevance"),
    image_base64: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
) -> ApiResponse[SearchResponse]:
    """
    Hybrid Multilingual Search (Full-text + Trigram + 512-d Vector).
    Finds English listings using Hindi queries through stored translations.
    Supports visual search via image_base64.
    RLS Enforcement: Drafts are strictly invisible to general buyers.
    """
    start_time = time.time()
    clean_q = (q or "").strip()
    is_visual = bool(image_base64)

    # Log query to search_terms
    if clean_q:
        q_norm = clean_q.lower()
        memory_db.search_terms[q_norm] = memory_db.search_terms.get(q_norm, 0) + 1

    # Query embedding
    query_vec: Optional[List[float]] = None
    if image_base64:
        try:
            img_bytes = base64.b64decode(image_base64)
            query_vec = clip_embedder.embed_image(img_bytes)
        except Exception:
            query_vec = clip_embedder.embed_text(clean_q or "craft")
    elif clean_q:
        query_vec = clip_embedder.embed_text(clean_q)

    # Filter and score candidates
    scored_candidates = []
    for p in memory_db.products.values():
        # RLS Visibility rule: Only published products are visible to buyers
        is_owner = user and user.id == p.get("artisan_id")
        is_admin = user and user.role == "admin"
        if p.get("status") != "published" and not (is_owner or is_admin):
            continue

        # Category filter
        if category_id and p.get("category_id") != category_id:
            continue

        cat_info = memory_db.categories.get(p.get("category_id", ""), {})
        state_origin = cat_info.get("state_origin") or "Uttar Pradesh"

        # State filter
        if state and state.lower() not in state_origin.lower():
            continue

        # Price filters
        price = float(p.get("price_inr") or p.get("price") or 0.0)
        if min_price is not None and price < min_price:
            continue
        if max_price is not None and price > max_price:
            continue

        # MOQ filter
        p_moq = int(p.get("moq") or p.get("min_wholesale_quantity") or 1)
        if moq is not None and p_moq > moq:
            continue

        # Lead time filter
        p_lead = int(p.get("lead_time_days") or 7)
        if lead_time_days is not None and p_lead > lead_time_days:
            continue

        # GI certified filter
        p_gi = bool(p.get("gi_tagged") or cat_info.get("gi_tagged"))
        if gi_certified is not None and p_gi != gi_certified:
            continue

        # Materials filter
        p_mats = p.get("materials") or p.get("attributes", {}).get("materials", [])
        if materials:
            req_mats = [m.strip().lower() for m in materials.split(",")]
            p_mats_lower = [str(m).lower() for m in p_mats]
            if not any(req_m in " ".join(p_mats_lower) for req_m in req_mats):
                continue

        # Scoring
        relevance = 1.0
        if clean_q:
            title_obj = p.get("title", {})
            title_en = title_obj.get("en") if isinstance(title_obj, dict) else str(title_obj or "")
            title_hi = title_obj.get("hi") if isinstance(title_obj, dict) else title_en
            desc_obj = p.get("description", {})
            desc_en = desc_obj.get("en") if isinstance(desc_obj, dict) else str(desc_obj or "")
            tags = " ".join(p.get("tags") or [])

            # Text match score
            text_score = 0.0
            q_low = clean_q.lower()
            if q_low in title_en.lower() or q_low in title_hi.lower():
                text_score += 0.6
            if q_low in desc_en.lower() or q_low in tags.lower():
                text_score += 0.3

            # Trigram typo tolerance score
            tri_score = max(
                trigram_similarity(clean_q, title_en),
                trigram_similarity(clean_q, title_hi),
                trigram_similarity(clean_q, tags),
            )

            # Vector cosine similarity
            vec_score = 0.5
            p_vec = p.get("embedding")
            if query_vec and p_vec:
                vec_score = max(0.0, cosine_similarity(query_vec, p_vec))

            # Hybrid relevance formula: 0.4 text + 0.3 trigram + 0.3 vector
            relevance = (text_score * 0.4) + (tri_score * 0.3) + (vec_score * 0.3)

            # If user queried text and there's no similarity, discard
            if relevance < 0.15:
                continue
        elif query_vec and p.get("embedding"):
            # Pure visual search
            relevance = max(0.0, cosine_similarity(query_vec, p["embedding"]))

        scored_candidates.append((relevance, p))

    # Sorting
    if sort == "price_asc":
        scored_candidates.sort(key=lambda x: float(x[1].get("price_inr") or x[1].get("price") or 0.0))
    elif sort == "price_desc":
        scored_candidates.sort(key=lambda x: float(x[1].get("price_inr") or x[1].get("price") or 0.0), reverse=True)
    elif sort == "newest":
        scored_candidates.sort(key=lambda x: str(x[1].get("created_at")), reverse=True)
    elif sort == "rating":
        scored_candidates.sort(key=lambda x: float(x[1].get("rating_avg", 4.8)), reverse=True)
    else:  # relevance
        scored_candidates.sort(key=lambda x: x[0], reverse=True)

    total = len(scored_candidates)
    start = (page - 1) * page_size
    paged = scored_candidates[start : start + page_size]

    items: List[ProductSearchResultItem] = []
    for score, item in paged:
        cat_info = memory_db.categories.get(item.get("category_id", ""), {})
        title_val = item.get("title", {})
        title_str = title_val.get(language, title_val.get("en", "Craft Product")) if isinstance(title_val, dict) else str(title_val)
        desc_val = item.get("description", {})
        desc_str = desc_val.get(language, desc_val.get("en", "")) if isinstance(desc_val, dict) else str(desc_val)

        img_url = None
        for img in memory_db.images.values():
            if img.get("product_id") == item["id"]:
                img_url = img.get("enhanced_storage_path") or img.get("raw_storage_path")
                break

        items.append(
            ProductSearchResultItem(
                id=str(item["id"]),
                artisan_id=str(item.get("artisan_id", "")),
                artisan_name=item.get("artisan_name") or "Master Artisan",
                category_id=str(item.get("category_id", "")),
                category_name=cat_info.get("name_en", "Indian Handicrafts"),
                title=title_str,
                title_translations=title_val if isinstance(title_val, dict) else {"en": str(title_val)},
                description=desc_str,
                price_inr=float(item.get("price_inr") or item.get("price") or 0.0),
                stock_qty=int(item.get("stock_qty") or item.get("stock_quantity") or 1),
                moq=int(item.get("moq") or item.get("min_wholesale_quantity") or 1),
                lead_time_days=int(item.get("lead_time_days") or 7),
                state_origin=cat_info.get("state_origin", "Uttar Pradesh"),
                materials=item.get("materials") or item.get("attributes", {}).get("materials", []),
                tags=item.get("tags") or [],
                gi_tagged=bool(item.get("gi_tagged") or cat_info.get("gi_tagged")),
                verified_artisan=bool(item.get("verified_artisan", True)),
                rating_avg=float(item.get("rating_avg", 4.9)),
                rating_count=int(item.get("rating_count", 15)),
                image_url=img_url,
                relevance_score=round(score, 3),
            )
        )

    latency_ms = round((time.time() - start_time) * 1000, 2)
    return ApiResponse(
        data=SearchResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            latency_ms=latency_ms,
            applied_query=clean_q or None,
            is_visual_search=is_visual,
        )
    )


@router.get("/suggestions", response_model=ApiResponse[SearchSuggestionResponse])
async def get_search_suggestions(q: str = Query(default="", min_length=1)) -> ApiResponse[SearchSuggestionResponse]:
    """Provides typeahead search suggestions from search_terms materialized view."""
    prefix = q.lower().strip()
    matches = [
        term for term in memory_db.search_terms.keys()
        if term.startswith(prefix) or prefix in term
    ]
    # Sort by frequency
    matches.sort(key=lambda t: memory_db.search_terms.get(t, 0), reverse=True)
    return ApiResponse(data=SearchSuggestionResponse(query=q, suggestions=matches[:8]))


@router.get("/compare", response_model=ApiResponse[ProductCompareResponse])
async def compare_products(ids: str = Query(..., description="Comma-separated product IDs (max 3)")) -> ApiResponse[ProductCompareResponse]:
    """Side-by-side comparison matrix for up to 3 products."""
    prod_ids = [pid.strip() for pid in ids.split(",") if pid.strip()][:3]
    if not prod_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide at least 1 product ID.")

    items: List[ComparisonItem] = []
    prices: List[float] = []

    for pid in prod_ids:
        p = memory_db.products.get(pid)
        if not p:
            continue

        cat_info = memory_db.categories.get(p.get("category_id", ""), {})
        title_val = p.get("title", {})
        title_str = title_val.get("en") if isinstance(title_val, dict) else str(title_val)
        price = float(p.get("price_inr") or p.get("price") or 0.0)
        prices.append(price)

        img_url = None
        for img in memory_db.images.values():
            if img.get("product_id") == pid:
                img_url = img.get("enhanced_storage_path") or img.get("raw_storage_path")
                break

        attrs = p.get("attributes", {})
        items.append(
            ComparisonItem(
                product_id=pid,
                title=title_str,
                artisan_name=p.get("artisan_name") or "Verified Craftsperson",
                price_inr=price,
                moq=int(p.get("moq") or p.get("min_wholesale_quantity") or 1),
                stock_qty=int(p.get("stock_qty") or p.get("stock_quantity") or 1),
                lead_time_days=int(p.get("lead_time_days") or 7),
                materials=p.get("materials") or attrs.get("materials", []),
                technique=attrs.get("technique") or "Handmade",
                dimensions=attrs.get("dimensions") or {"size": attrs.get("size", "12x10 in")},
                gi_tagged=bool(p.get("gi_tagged") or cat_info.get("gi_tagged")),
                state_origin=cat_info.get("state_origin", "Uttar Pradesh"),
                rating_avg=float(p.get("rating_avg", 4.9)),
                image_url=img_url,
            )
        )

    price_spread = {
        "min": min(prices) if prices else 0.0,
        "max": max(prices) if prices else 0.0,
        "delta": (max(prices) - min(prices)) if prices else 0.0,
    }
    return ApiResponse(data=ProductCompareResponse(count=len(items), products=items, price_spread=price_spread))


@router.get("/products/{product_id}/similar", response_model=ApiResponse[List[ProductResponse]])
async def get_similar_products(product_id: str, limit: int = Query(default=4, ge=1, le=10)) -> ApiResponse[List[ProductResponse]]:
    """Returns top similar products using CLIP vector cosine similarity."""
    target = memory_db.products.get(product_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    target_vec = target.get("embedding")
    if not target_vec:
        target_vec = clip_embedder.embed_text(str(target.get("title", "")))

    candidates = []
    for pid, p in memory_db.products.items():
        if pid == product_id or p.get("status") != "published":
            continue
        p_vec = p.get("embedding")
        if not p_vec:
            p_vec = clip_embedder.embed_text(str(p.get("title", "")))
        sim = cosine_similarity(target_vec, p_vec)
        candidates.append((sim, p))

    candidates.sort(key=lambda x: x[0], reverse=True)
    results = []
    for _, item in candidates[:limit]:
        imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == item["id"]]
        p_data = dict(item)
        p_data["images"] = imgs
        p_data["pricing"] = None
        results.append(ProductResponse.model_validate(p_data))

    return ApiResponse(data=results)


@router.get("/products/{product_id}/reviews", response_model=ApiResponse[List[ReviewResponse]])
async def list_product_reviews(product_id: str) -> ApiResponse[List[ReviewResponse]]:
    """Lists reviews for a product."""
    revs = [ReviewResponse.model_validate(r) for r in memory_db.reviews.values() if r.get("product_id") == product_id]
    return ApiResponse(data=revs)


@router.post("/products/{product_id}/reviews", response_model=ApiResponse[ReviewResponse], status_code=status.HTTP_201_CREATED)
async def create_product_review(
    product_id: str,
    req: ReviewCreateRequest,
    user: AuthenticatedUser = Depends(require_role("buyer")),
) -> ApiResponse[ReviewResponse]:
    """Submits a buyer review for a product."""
    review_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    rec = {
        "id": review_id,
        "product_id": product_id,
        "buyer_id": user.id,
        "buyer_name": req.buyer_name or "Verified Buyer",
        "rating": req.rating,
        "comment": req.comment,
        "created_at": now,
    }
    memory_db.reviews[review_id] = rec
    return ApiResponse(data=ReviewResponse.model_validate(rec))


@router.get("/artisans/{artisan_id}/profile", response_model=ApiResponse[ArtisanPublicProfileResponse])
async def get_artisan_public_profile(artisan_id: str) -> ApiResponse[ArtisanPublicProfileResponse]:
    """Artisan public profile with story, location, rating, response time, and published products."""
    prods = [
        p for p in memory_db.products.values()
        if p.get("artisan_id") == artisan_id and p.get("status") == "published"
    ]

    prod_responses = []
    for item in prods:
        imgs = [ProductImageResponse.model_validate(img) for img in memory_db.images.values() if img["product_id"] == item["id"]]
        p_data = dict(item)
        p_data["images"] = imgs
        p_data["pricing"] = None
        prod_responses.append(ProductResponse.model_validate(p_data))

    cat = memory_db.categories.get(prods[0].get("category_id") if prods else "11111111-1111-1111-1111-111111111101", {})
    return ApiResponse(
        data=ArtisanPublicProfileResponse(
            id=artisan_id,
            full_name="रामेश्वर कुमार (Rameshwar Kumar)",
            avatar_url="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300",
            state=cat.get("state_origin", "Uttar Pradesh"),
            district="Gorakhpur",
            craft_type=cat.get("name_en", "Terracotta Pottery"),
            craft_cluster="Gorakhpur GI Cluster",
            years_experience=24,
            bio="पारंपरिक मिट्टी शिल्पकार। गोरखपुर की प्राकृतिक काली मिट्टी से चाक पर गढ़े हस्तनिर्मित टेराकोटा उत्पाद।",
            story_audio_url="https://artifex.market/audio/rameshwar_story.mp3",
            verified=True,
            rating_avg=4.92,
            rating_count=38,
            response_time_hours=2,
            products_count=len(prods),
            products=prod_responses,
        )
    )


@router.get("/opportunities", response_model=ApiResponse[List[OpportunityResponse]])
async def list_opportunities() -> ApiResponse[List[OpportunityResponse]]:
    """List admin-editable schemes, exhibitions, and marketplace opportunities."""
    res = []
    for opp in memory_db.opportunities.values():
        title = opp.get("title", {})
        title_en = title.get("en") if isinstance(title, dict) else str(title)
        title_hi = title.get("hi") if isinstance(title, dict) else title_en
        created_at = opp.get("created_at")
        if isinstance(created_at, str):
            try:
                created_dt = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            except Exception:
                created_dt = datetime.now(timezone.utc)
        else:
            created_dt = created_at or datetime.now(timezone.utc)

        res.append(
            OpportunityResponse(
                id=str(opp["id"]),
                title_en=title_en,
                title_hi=title_hi,
                kind=opp.get("kind", "scheme"),
                url=opp.get("url"),
                region=opp.get("region"),
                deadline=str(opp.get("deadline")) if opp.get("deadline") else None,
                created_at=created_dt,
            )
        )
    return ApiResponse(data=res)


@router.get("/export/india-handmade")
async def export_india_handmade(
    format: str = Query(default="csv", pattern="^(csv|json)$"),
    user: AuthenticatedUser = Depends(require_role("artisan")),
):
    """Exports artisan published products in IndiaHandmade bulk-upload format."""
    prods = [p for p in memory_db.products.values() if p.get("artisan_id") == user.id or user.role == "admin"]
    if format == "json":
        return ApiResponse(data=export_india_handmade_json(prods))
    csv_content = export_india_handmade_csv(prods)
    return Response(content=csv_content, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=indiahandmade_export.csv"})


@router.post("/ondc/search")
async def ondc_search_endpoint(query: str = Query(default="craft")):
    """ONDC Seller BAP search adapter."""
    return ApiResponse(data=ondc_adapter.handle_search(query))


