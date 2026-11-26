"""
Catalog, Product, Craft Category, and Draft Review Schemas.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class CategoryResponse(BaseModel):
    id: str
    name_en: str
    name_hi: str
    gi_tagged: bool
    state_origin: str
    icon_name: str
    base_hourly_wage: float


class ProductDraftCreateRequest(BaseModel):
    category_id: str
    raw_image_url: str = Field(..., description="Storage path or URL to uploaded raw craft photo")
    raw_audio_url: Optional[str] = Field(default=None, description="Storage path to voice note")
    artisan_language: str = Field(default="hi")
    estimated_hours: float = Field(default=1.0, ge=0.1)
    material_cost: float = Field(default=0.0, ge=0.0)
    materials: List[str] = Field(default_factory=list)
    initial_title: Optional[str] = None


class ProductApproveRequest(BaseModel):
    final_title: str
    final_description: str
    final_price: float = Field(..., ge=1.0)
    materials: Optional[List[str]] = None
    use_enhanced_image: bool = True
    min_wholesale_quantity: int = Field(default=10, ge=1)
    wholesale_discount_pct: float = Field(default=15.0, ge=0.0, le=100.0)
    stock_quantity: int = Field(default=1, ge=0)


class ProductRejectRequest(BaseModel):
    reason: str = Field(default="revert_enhancement")
    revert_to_raw_image: bool = True


class ProductImageResponse(BaseModel):
    id: str
    raw_storage_path: str
    enhanced_storage_path: Optional[str] = None
    is_primary: bool
    is_enhanced_approved: bool
    fidelity_score: Optional[float] = None
    ssim: Optional[float] = None
    color_delta_e: Optional[float] = None
    fidelity_passed: bool = True
    model_name: Optional[str] = None


class PricingBreakdownResponse(BaseModel):
    recommended_price: float
    confidence: float
    material_cost: float
    labor_cost: float
    complexity_premium: float
    market_adjustment: float
    shap_breakdown: List[Dict[str, Any]] = Field(default_factory=list)
    wholesale_tiers: List[Dict[str, Any]] = Field(default_factory=list)


class ProductResponse(BaseModel):
    id: str
    artisan_id: str
    category_id: str
    status: str
    title: Any
    title_translations: Dict[str, str] = Field(default_factory=dict)
    description: Any
    description_translations: Dict[str, str] = Field(default_factory=dict)
    materials: List[str] = Field(default_factory=list)
    estimated_hours: float = 1.0
    material_cost: float = 0.0
    price: float = 0.0
    min_wholesale_quantity: int = 1
    wholesale_discount_pct: float = 15.0
    stock_quantity: int = 1
    dimensions: Dict[str, Any] = Field(default_factory=dict)
    images: List[ProductImageResponse] = Field(default_factory=list)
    pricing: Optional[PricingBreakdownResponse] = None
    created_at: datetime
    updated_at: datetime


class UploadUrlRequest(BaseModel):
    bucket: str = Field(default="artifex-media")
    file_name: str = Field(..., min_length=1, max_length=255)
    content_type: str = Field(default="image/jpeg")
    file_size_bytes: Optional[int] = Field(default=None, ge=1)
    expires_in_seconds: Optional[int] = Field(default=900, ge=60, le=3600)


class UploadUrlResponse(BaseModel):
    bucket: str
    storage_path: str
    upload_url: str
    public_or_signed_url: str


class ExtractedMetadataSchema(BaseModel):
    name: Optional[str] = None
    category_slug: Optional[str] = None
    materials: List[str] = Field(default_factory=list)
    size: Optional[str] = None
    weight: Optional[str] = None
    colours: List[str] = Field(default_factory=list)
    technique: Optional[str] = None
    use_cases: List[str] = Field(default_factory=list)
    craft_story: Optional[str] = None
    care_instructions: Optional[str] = None
    price_mentioned: Optional[float] = None
    quantity: Optional[int] = None
    confidence: float = 0.95
    missing_fields: List[str] = Field(default_factory=list)


class CatalogDraftGenerateRequest(BaseModel):
    voice_note_id: Optional[str] = None
    raw_transcript: Optional[str] = None
    source_language: str = Field(default="hi")
    category_id: Optional[str] = None
    category_slug: Optional[str] = None
    artisan_id: Optional[str] = None
    gi_proof_verified: bool = False
    toggled_languages: Optional[List[str]] = Field(default_factory=lambda: ["en", "hi"])
    estimated_hours: Optional[float] = 6.0
    material_cost: Optional[float] = 250.0


class CatalogDraftGenerateResponse(BaseModel):
    product_id: str
    status: str = "draft"
    ai_generated: bool = True
    is_fallback: bool = False
    ai_model: Optional[str] = "deterministic-heuristics-v1"
    source_language: str
    extracted_metadata: ExtractedMetadataSchema
    missing_fields: List[str]
    titles: Dict[str, str]
    descriptions: Dict[str, str]
    tags: List[str]
    craft_stories: Dict[str, str]
    overall_mean_chrf: float
    review_required: bool
    safety_warnings: List[str]
    voice_note_id: Optional[str] = None
    ai_job_id: str


# ============================================================================
# PHASE 7 SCHEMAS
# ============================================================================

class ProductUpdateRequest(BaseModel):
    title: Optional[str] = None
    title_translations: Optional[Dict[str, str]] = None
    description: Optional[str] = None
    description_translations: Optional[Dict[str, str]] = None
    craft_story: Optional[str] = None
    craft_story_translations: Optional[Dict[str, str]] = None
    materials: Optional[List[str]] = None
    price: Optional[float] = None
    price_inr: Optional[float] = None
    moq: Optional[int] = Field(default=None, ge=1)
    stock_qty: Optional[int] = Field(default=None, ge=0)
    lead_time_days: Optional[int] = Field(default=None, ge=1)
    attributes: Optional[Dict[str, Any]] = None
    tags: Optional[List[str]] = None


class ProductPublishRequest(BaseModel):
    final_price: Optional[float] = None
    stock_qty: Optional[int] = 1
    moq: Optional[int] = 1
    lead_time_days: Optional[int] = 7
    notes: Optional[str] = None


class ProductPublishResponse(BaseModel):
    product_id: str
    status: str
    message: str
    published_at: datetime
    ai_embedding_job_id: Optional[str] = None


class BulkActionRequest(BaseModel):
    action: str = Field(..., description="'archive' | 'publish' | 'delete' | 'mark_out_of_stock' | 'mark_in_stock'")
    product_ids: List[str] = Field(..., min_length=1)


class BulkActionResponse(BaseModel):
    action: str
    processed_count: int
    updated_ids: List[str]
    failed_ids: List[str] = Field(default_factory=list)


class StockUpdateRequest(BaseModel):
    stock_qty: int = Field(..., ge=0)
    lead_time_days: Optional[int] = Field(default=None, ge=1)


class ShareCardResponse(BaseModel):
    product_id: str
    deep_link: str
    web_url: str
    whatsapp_text: str
    title: str
    price_inr: float
    craft_cluster: str
    image_url: Optional[str] = None
    qr_code_svg: str


class SearchFilters(BaseModel):
    category_id: Optional[str] = None
    state: Optional[str] = None
    materials: Optional[List[str]] = None
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    moq: Optional[int] = None
    technique: Optional[str] = None
    lead_time_days: Optional[int] = None
    gi_certified: Optional[bool] = None
    verified_artisan: Optional[bool] = None
    language: Optional[str] = None


class ProductSearchResultItem(BaseModel):
    id: str
    artisan_id: str
    artisan_name: str
    category_id: str
    category_name: str
    title: str
    title_translations: Dict[str, str] = Field(default_factory=dict)
    description: str
    price_inr: float
    stock_qty: int
    moq: int
    lead_time_days: int
    state_origin: str
    materials: List[str] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)
    gi_tagged: bool = False
    verified_artisan: bool = False
    rating_avg: float = 4.8
    rating_count: int = 12
    image_url: Optional[str] = None
    relevance_score: float = 1.0


class SearchResponse(BaseModel):
    items: List[ProductSearchResultItem]
    total: int
    page: int
    page_size: int
    latency_ms: float
    applied_query: Optional[str] = None
    is_visual_search: bool = False


class SearchSuggestionResponse(BaseModel):
    query: str
    suggestions: List[str]


class ComparisonItem(BaseModel):
    product_id: str
    title: str
    artisan_name: str
    price_inr: float
    moq: int
    stock_qty: int
    lead_time_days: int
    materials: List[str]
    technique: Optional[str]
    dimensions: Dict[str, Any]
    gi_tagged: bool
    state_origin: str
    rating_avg: float
    image_url: Optional[str] = None


class ProductCompareResponse(BaseModel):
    count: int
    products: List[ComparisonItem]
    price_spread: Dict[str, float]


class ReviewCreateRequest(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(..., min_length=2)
    buyer_name: Optional[str] = "Verified Buyer"


class ReviewResponse(BaseModel):
    id: str
    product_id: str
    buyer_id: str
    buyer_name: str
    rating: int
    comment: str
    created_at: datetime


class ArtisanPublicProfileResponse(BaseModel):
    id: str
    full_name: str
    avatar_url: Optional[str] = None
    state: str
    district: Optional[str] = None
    craft_type: str
    craft_cluster: str
    years_experience: int
    bio: str
    story_audio_url: Optional[str] = None
    verified: bool
    rating_avg: float
    rating_count: int
    response_time_hours: int = 4
    products_count: int
    products: List[ProductResponse] = Field(default_factory=list)


class OpportunityResponse(BaseModel):
    id: str
    title_en: str
    title_hi: str
    kind: str
    url: Optional[str] = None
    region: Optional[str] = None
    deadline: Optional[str] = None
    created_at: datetime
