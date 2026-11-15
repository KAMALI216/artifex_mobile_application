# Artifex Architecture & PPT Feature Traceability Matrix

This document maps every feature from the original product vision and presentation deck directly to its corresponding mobile screen, API endpoint, database table/view, and automated test suite. All features are verified and locally reproducible.

---

## Traceability Summary Table

| PPT Feature Name | Mobile Screen / Component | Backend API Endpoint | Database Table / Migration | Automated Test Suite | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **1. Photo-to-Catalog** | `apps/mobile/app/(artisan)/capture.tsx`<br>`apps/mobile/src/components/ImageCompare.tsx` | `POST /v1/images/enhance`<br>`GET /v1/ai-jobs/{id}`<br>`POST /api/v1/upload-url` | `public.product_images`<br>`public.ai_jobs`<br>`storage.buckets: artifex-media` | `services/ml/tests/test_image_studio_pipeline.py`<br>`services/ml/tests/test_fidelity_guardrail.py`<br>`apps/mobile/tests/imageStudio.test.tsx` | **DONE** |
| **2. Voice Input (ASR)** | `apps/mobile/app/(artisan)/voice.tsx`<br>`apps/mobile/src/services/speech.ts` | `POST /v1/voice/transcribe`<br>`POST /voice/transcribe` | `public.voice_notes`<br>`public.ai_jobs`<br>`storage.buckets: artifex-audio` | `services/ml/tests/test_speech_and_story.py`<br>`services/api/tests/test_phase5_endpoints.py`<br>`apps/mobile/tests/phase5MobileVoice.test.ts` | **DONE** |
| **3. AI Description Generation** | `apps/mobile/app/(artisan)/review.tsx`<br>`apps/mobile/src/services/catalog.ts` | `POST /v1/catalog/draft`<br>`POST /api/v1/products` | `public.products`<br>`public.ai_jobs` | `services/ml/tests/test_speech_and_story.py`<br>`services/api/tests/test_phase7_catalog_endpoints.py` | **DONE** |
| **4. Multilingual Catalog** | `apps/mobile/app/(artisan)/review.tsx`<br>`apps/mobile/src/services/i18n.ts` | `POST /v1/catalog/draft`<br>`GET /v1/catalog/categories` | `public.products (bilingual jsonb)`<br>`public.craft_categories` | `services/api/tests/test_phase7_catalog_endpoints.py`<br>`apps/mobile/tests/i18n.test.ts` | **DONE** |
| **5. Smart Pricing & Fair Wage** | `apps/mobile/app/(artisan)/pricing.tsx`<br>`apps/mobile/src/components/PriceBreakdownCard.tsx` | `POST /v1/pricing/cost-sheet`<br>`POST /v1/pricing/suggest`<br>`POST /v1/pricing/{id}/accept`<br>`GET /v1/pricing/comparables` | `public.cost_sheets`<br>`public.price_suggestions`<br>`public.market_prices` | `services/ml/tests/test_pricing_model.py`<br>`services/ml/tests/test_phase6_pricing_gate.py`<br>`services/api/tests/test_phase6_pricing_endpoints.py`<br>`apps/mobile/tests/phase6MobilePricing.test.ts` | **DONE** |
| **6. B2B Linkage & RFQ Engine** | `apps/mobile/app/(buyer)/rfq.tsx`<br>`apps/mobile/app/(buyer)/product/[id].tsx` | `POST /api/v1/rfq`<br>`GET /api/v1/rfq`<br>`POST /api/v1/rfq/{id}/quotes`<br>`POST /api/v1/rfq/{id}/quotes/{bid_id}/accept` | `public.rfqs`<br>`public.rfq_bids`<br>`public.notifications` | `services/api/tests/test_rfq_and_orders.py`<br>`apps/mobile/tests/phase8Phase9Mobile.test.ts` | **DONE** |
| **7. Catalog Management** | `apps/mobile/app/(artisan)/dashboard.tsx`<br>`apps/mobile/src/services/catalog.ts` | `GET /api/v1/products`<br>`PUT /api/v1/products/{id}`<br>`POST /api/v1/products/{id}/publish`<br>`POST /api/v1/products/{id}/archive`<br>`POST /api/v1/products/bulk` | `public.products`<br>`public.product_images` | `services/api/tests/test_catalog.py`<br>`services/api/tests/test_phase7_catalog_endpoints.py` | **DONE** |
| **8. Buyer Marketplace** | `apps/mobile/app/(buyer)/explore.tsx`<br>`apps/mobile/src/components/VirtualCraftList.tsx` | `GET /api/v1/catalog/search`<br>`GET /api/v1/catalog/suggestions`<br>`GET /api/v1/catalog/compare`<br>`POST /api/v1/orders` | `public.products (pgvector 512-d)`<br>`public.orders`<br>`public.order_items` | `tests/test_search_p95_gate.py`<br>`tests/locustfile_search.py`<br>`services/api/tests/test_rfq_and_orders.py` | **DONE** |
| **9. Learn & Improve (Analytics)** | `apps/mobile/app/(artisan)/insights.tsx`<br>`apps/mobile/src/services/analytics.ts` | `POST /analytics/events`<br>`GET /analytics/funnels/artisan-activation`<br>`GET /analytics/funnels/buyer`<br>`GET /analytics/cohorts`<br>`GET /v1/insights/overview` | `public.events`<br>`public.user_consents`<br>`public.mv_artisan_activation_funnel` | `tests/test_phase10_analytics.py`<br>`apps/mobile/tests/phase10Analytics.test.ts` | **DONE** |

---

## Detailed Architectural Verification

### 1. Photo-to-Catalog Pipeline
- **Screen**: `capture.tsx` with guided framing silhouette overlays (`guidedFraming={true}`).
- **Backend**: Ingests craft photos, executes Zero-DCE++ light enhancement, rembg background cleanup, and validates $\Delta E \le 8.0$, $\text{SSIM} \ge 0.85$, and $\text{CLIP Sim} \ge 0.92$.
- **Database**: Saved in `product_images` table with signed Supabase storage URLs in `artifex-media`.

### 2. Voice Input (ASR)
- **Screen**: `voice.tsx` with large tap-to-talk button and real-time audio visualization.
- **Backend**: Preprocesses audio at 16kHz mono, applies VAD and craft domain biasing, routes between IndicConformer and Whisper.
- **Database**: Saved in `voice_notes` and tracked in `ai_jobs`.

### 3. AI Description Generation
- **Screen**: `review.tsx` presenting side-by-side drafts with audio read-aloud playback.
- **Backend**: Pydantic schema-constrained extraction without invented facts, generates titles $\le 70$ chars, descriptions 80-150 words, and 8-12 search tags.

### 4. Multilingual Catalog
- **Screen**: Language tabs across Hindi, Tamil, Telugu, Kannada, Bengali, and English.
- **Backend**: IndicTrans2 translation with protected GI cluster glossary terms (`chrF++ > 65.0`).
- **Database**: Stored in `products.title` and `products.description` as bilingual/multilingual JSONB structures.

### 5. Smart Pricing & Fair Wage Engine
- **Screen**: `pricing.tsx` with `PriceBreakdownCard` displaying material costs, labor hours, and living wage floor.
- **Backend**: Deterministic cost-plus formulation combined with XGBoost and SHAP explanation chips.
- **Database**: Persisted in `cost_sheets` and `price_suggestions`.

### 6. B2B Linkage & RFQ Engine
- **Screen**: Buyer submit inquiry (`rfq.tsx`) and artisan voice alerts (`artisan/rfqs.tsx`).
- **Backend**: Multi-artisan matching based on craft cluster and capability, quote bidding, and acceptance transitioning into confirmed orders.
- **Database**: Managed across `rfqs`, `rfq_bids`, and `notifications`.

### 7. Catalog Management
- **Screen**: Artisan catalog manager with inventory counters, duplicate, archive, and batch operations.
- **Backend**: Full CRUD endpoints with optimistic concurrency checks and artisan role enforcement.

### 8. Buyer Marketplace
- **Screen**: Virtualized grid (`VirtualCraftList.tsx`) with image-based visual search and faceted filters.
- **Backend**: Hybrid full-text and pgvector 512-d CLIP vector search achieving p95 search latency $< 150\text{ ms}$.

### 9. Learn & Improve (Telemetry & Retention)
- **Screen**: Insights dashboard with localized voice audio narrative summary.
- **Backend**: Privacy-preserving analytics engine with IP CIDR anonymization and PII scrubbing.
- **Database**: PostHog telemetry and materialized views (`mv_artisan_activation_funnel`, `mv_buyer_conversion_funnel`).

