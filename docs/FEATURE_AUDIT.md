# Artifex Feature Implementation Audit Report

> **Audit Type**: Strict Read-Only Codebase & Test Verification  
> **Date**: 2026-11-24  
> **Scope**: Mobile (`apps/mobile`), Backend API (`services/api`), ML Pipeline (`services/ml`), and Database Migrations (`supabase/migrations/`)  
> **Rules Enforced**: Evidence cited strictly from source code (`file:line`), test executions, and migration definitions. No assumptions, credentials, or promotional claims trusted.

---

## 1. Summary

| Category | Total Features | DONE | PARTIAL | MOCKED | MISSING | UNVERIFIED |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Main Features (M1 – M9)** | 9 | 7 | 2 | 0 | 0 | 0 |
| **Additional Features (A1 – A11)** | 11 | 2 | 3 | 0 | 6 | 0 |
| **Total** | **20** | **9** | **5** | **0** | **6** | **0** |

- **Main Features Breakdown**:
  - **DONE (7)**: M2 (Voice Cataloging), M3 (AI Listing Content), M4 (Smart Pricing), M5 (Catalog Management), M6 (Marketplace & Discovery), M7 (B2B Linkage & Orders), M9 (Foundation).
  - **PARTIAL (2)**: M1 (AI Image Studio), M8 (Learn & Improve Insights).
  - **MOCKED (0)**
  - **MISSING (0)**
  - **UNVERIFIED (0)**

- **Additional Features Breakdown**:
  - **DONE (2)**: A5 (Fair-Wage Transparency Badge), A9 (Duplicate / Copy Detection).
  - **PARTIAL (3)**: A2 (Authenticity Passport), A4 (Festival & Demand Planner / Capacity Calendar), A7 (WhatsApp-First Sharing).
  - **MOCKED (0)**
  - **MISSING (6)**: A1 (Cooperative Bulk Orders), A3 ("Ask Artifex" Voice Assistant), A6 (Custom-Order Brief from Photo), A8 (Export-Readiness Helper), A10 (Measured Impact Dashboard), A11 (AR Preview).
  - **UNVERIFIED (0)**

---

## 2. Master Feature Implementation Matrix

| ID | Feature | Status | Screen / Component | API Endpoint / Service | DB Table (Migration) | Test (File & Run Result) | Real or Fake? |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **M1** | AI Image Studio | **PARTIAL** | `image-studio.tsx:32`<br>`ImageEditorModal.tsx:35` | `services/api/src/routers/image.py:61`<br>`services/ml/src/image/pipeline.py:48` | `ai_jobs`<br>(`20261027000003:9`)<br>`product_images`<br>(`20261027000002:139`) | `imageStudio.test.tsx:20`<br>(PASS)<br>`prompt10Fixes.test.ts:173`<br>(PASS) | **Partial**: Backend has real OpenCV/SSIM/CIEDE2000 pipeline; mobile crop is real; but Image Studio screen displays hardcoded `INITIAL_IMAGES` without invoking API. |
| **M2** | Voice Cataloging | **DONE** | `LiveSpeechModal.tsx:48`<br>`add-product.tsx:2070` | `services/api/src/routers/voice.py:75`<br>`POST /voice/transcribe`<br>`POST /voice/extract-field` | `voice_notes`<br>(`20261027000002:158`) | `phase5MobileVoice.test.ts:35`<br>(PASS)<br>`prompt10Fixes.test.ts:124`<br>(PASS) | **Real**: Real microphone recording via `expo-av`, Base64 ASR pipeline, Gemini/Whisper backend, editable text, DB sync. |
| **M3** | AI Listing Content & Translation | **DONE** | `AiDescriptionModal.tsx:55`<br>`add-product.tsx:2084` | `services/api/src/routers/ai.py:35`<br>`POST /ai/generate-description`<br>`POST /ai/generate-story` | `products.title`<br>`products.description`<br>(`20261027000002:115`) | `enhancements10.test.tsx:75`<br>(PASS) | **Real**: Real Gemini/OpenCode integration in `ai_provider.py` with multi-tier API keys and structured JSON extraction. |
| **M4** | Smart Pricing Engine | **DONE** | `PriceBreakdownCard.tsx:40`<br>`pricing.ts:45`<br>`add-product.tsx:1805` | `services/api/src/routers/pricing.py:65`<br>`POST /pricing/calculate` | `categories`<br>(`20261027000002:75`)<br>`cost_sheets`<br>(`20261027000002:182`) | `phase6MobilePricing.test.ts:30`<br>(PASS) | **Real**: Real deterministic cost-plus math, skill multipliers, craft reason breakdown, artisan sets final price. |
| **M5** | Catalog Management | **DONE** | `add-product.tsx:885`<br>`products.tsx:90`<br>`product-details.tsx:40` | `catalogSupabase.ts:80`<br>`services/api/src/routers/catalog.py:240` | `products`<br>(`20261027000002:109`)<br>`product_images`<br>(`20261027000002:139`) | `applicationFixesAndOrderWorkflow.test.ts:187`<br>(PASS) | **Real**: Direct Supabase CRUD, real-time channel sync, pull-to-refresh, zero mock fallbacks. |
| **M6** | Marketplace & Buyer Discovery | **DONE** | `app/(buyer)/index.tsx:210`<br>`app/(artisan)/profile.tsx:40` | Direct Supabase &<br>`services/api/src/routers/catalog.py:350` | `products`<br>(`20261027000002:109`)<br>`public_artisan_cards`<br>(`20261027000006:9`) | `mobileE2E.test.ts:45`<br>(PASS)<br>`catalogImageResolution.test.ts:25`<br>(PASS) | **Real**: Real Supabase queries, category chips, state filters, GI certification badges, side-by-side compare drawer. |
| **M7** | B2B Linkage (RFQ, Chat, Orders) | **DONE** | `rfqs.tsx:50`<br>`opportunities.tsx:60`<br>`messages.tsx:50`<br>`orders.tsx:120` | `services/api/src/routers/orders.py:40`<br>`services/api/src/routers/rfq.py:50`<br>`services/api/src/routers/chat.py:40` | `rfqs`, `rfq_quotes`<br>`conversations`, `messages`<br>`orders`, `order_events`<br>(`20261027000003:41-157`) | `applicationFixesAndOrderWorkflow.test.ts:80, 205`<br>(PASS) | **Real**: Realtime messaging, quotation counter-offers, 6-stage order state machine via `transition_order_status` RPC with escrow release. |
| **M8** | Learn and Improve (Insights) | **PARTIAL** | `insights.tsx:30`<br>`ArtisanInsightsView.tsx:20` | Direct Supabase &<br>`services/api/src/routers/analytics.py:85` | `orders` & `products`<br>(`20261027000002:109`)<br>`demand_index`<br>(`20261027000003:266`) | `phase10Analytics.test.ts:30`<br>(PASS) | **Partial**: Sales revenue and order funnels query live Supabase tables; cluster demand score (+34%, 84/100) and pricing benchmarks are hardcoded UI text. |
| **M9** | Foundation (Auth, Spoken, Outbox) | **DONE** | `login.tsx:40`<br>`welcome.tsx:30`<br>`consent.tsx:25`<br>`SpeakScreenButton.tsx:20` | `services/api/src/routers/auth.py:40`<br>`services/api/src/routers/admin.py:75` | `profiles`<br>(`20261027000002:9`)<br>`consent_records`<br>(`20261101000011:38`) | `authStore.test.ts:25`<br>(PASS)<br>`outbox.test.ts:20`<br>(PASS) | **Real**: Real Supabase auth, encrypted SecureStore language persistence, TTS spoken prompts, offline AsyncStorage outbox. (Phone SMS gateway is stubbed). |
| **A1** | Cooperative / Group Bulk Orders | **MISSING** | *None* | *None* | *None* | *None* | **Missing**: RFQs are 1:1 buyer-to-artisan. No multi-artisan splitting logic or cooperative pooling. |
| **A2** | Authenticity Passport (QR & GI) | **PARTIAL** | `ProductQrModal.tsx:14`<br>`product-details.tsx:537` | `services/api/src/routers/catalog.py:1037`<br>`GET /catalog/products/{id}/share` | `products.gi_proof_verified`<br>(`20261027000002:109`) | `profileAndProductDetails.test.ts:70`<br>(PASS) | **Partial**: QR code rendering, GI certificate tag, and deep linking work; audio greeting and making-of photo stages are missing. |
| **A3** | "Ask Artifex" Voice Assistant | **MISSING** | *None* | `craft_extractor.py:82`<br>(system prompt only) | *None* | *None* | **Missing**: Only field-level ASR exists; no conversational voice assistant interface. |
| **A4** | Festival Planner & Capacity Calendar | **PARTIAL** | `CapacityCalendar.tsx:27` | `services/api/src/routers/analytics.py:85`<br>`GET /analytics/demand-index` | `demand_index`<br>(`20261027000003:266`) | `phase8Phase9Mobile.test.ts:348`<br>(PASS) | **Partial**: `CapacityCalendar` component exists and tests pass; backend stores seasonal demand multipliers; but no dedicated festival planning UI is wired. |
| **A5** | Fair-Wage Transparency Badge | **DONE** | `PriceBreakdownCard.tsx:162`<br>`insights.tsx:134` | `services/api/src/routers/pricing.py:126` | `categories.base_hourly_wage`<br>(`20261027000002:84`) | `phase6MobilePricing.test.ts:40`<br>(PASS) | **Real**: Real calculation verifying hourly compensation against cluster base wage, rendering "Fair Wage Certified ✨" badge. |
| **A6** | Custom-Order Brief from Photo | **MISSING** | *None* | *None* | *None* | *None* | **Missing**: No image-to-brief computer vision extraction pipeline. |
| **A7** | WhatsApp-First Sharing | **PARTIAL** | `products.tsx:862` | `services/api/src/routers/catalog.py:1037` | `products`<br>(`20261027000002:109`) | `test_phase7_catalog_endpoints.py` | **Partial**: Mobile generates share card and invokes WhatsApp via Linking API; automated Gupshup/Twilio bot is a stub. |
| **A8** | Export-Readiness Helper | **MISSING** | *None* | *None* | *None* | *None* | **Missing**: Zero code, endpoints, or database schema. |
| **A9** | Duplicate / Copy Detection | **DONE** | `AdminDashboard.tsx:210` | `services/ml/src/embeddings/clip_embedder.py:25`<br>`services/api/src/services/moderation.py:4` | `model_registry`, `audit_log`<br>(`20261027000003:281, 298`) | `test_phase9_admin.py:256` | **Real**: Real CLIP visual embeddings / perceptual hashing flagging duplicate listings with cosine similarity > 0.97. |
| **A10** | Measured Impact Dashboard | **MISSING** | *None* | *None* | *None* | *None* | **Missing**: Zero ESG, carbon, or community impact metrics. |
| **A11** | AR Preview | **MISSING** | *None* | *None* | *None* | *None* | **Missing**: Zero 3D models (`.usdz`, `.glb`) or AR QuickLook viewers. |

---

## 3. Evidence Notes per Feature

### Main Features (M1 – M9)
- **M1 AI Image Studio (`PARTIAL`)**:
  - `apps/mobile/src/components/DraggableCropBox.tsx:28` & `imageCropper.ts:243` provide real client-side freehand and aspect-ratio cropping.
  - `services/ml/src/image/pipeline.py:48-178` executes a full 9-step OpenCV pipeline with CIEDE2000, edge-SSIM, and auto-reversion (`fidelity.py:127`).
  - *Gap*: `apps/mobile/app/(artisan)/image-studio.tsx:32-58` initializes with hardcoded sample images (`INITIAL_IMAGES`) and static mock metrics; it does not dispatch image bytes to `POST /v1/images/enhance`.
- **M2 Voice Cataloging (`DONE`)**:
  - `apps/mobile/src/components/LiveSpeechModal.tsx:163` records audio via `expo-av` and streams Base64 chunks to backend.
  - `services/api/src/routers/voice.py:75, 155` transcribes regional speech (`ta`, `hi`, `en`) via Gemini or local Whisper fallback and extracts craft fields.
  - `LiveSpeechModal.tsx:484` allows user manual text editing and prevents background overwrite (`hasUserManuallyEdited`).
- **M3 AI Listing Content & Multilingual Translation (`DONE`)**:
  - `apps/mobile/src/components/AiDescriptionModal.tsx:120` prompts backend with product parameters.
  - `services/api/src/services/ai_provider.py:140` calls Gemini/OpenCode models to generate titles, descriptions, and craft stories.
  - Saved to `products.title` and `products.description` as multilingual JSONB in Supabase.
- **M4 Smart Pricing Engine (`DONE`)**:
  - `apps/mobile/src/services/pricing.ts:45` implements deterministic cost-plus pricing: materials + (hours × wage × skill multiplier) + packaging + shipping margin.
  - `PriceBreakdownCard.tsx:40` renders step-by-step breakdown and reason tags.
  - `add-product.tsx:1810` guarantees the artisan sets the final price.
- **M5 Catalog Management (`DONE`)**:
  - `apps/mobile/app/(artisan)/products.tsx:90` loads directly from Supabase via `catalogSupabaseService.fetchArtisanProducts`.
  - Zero mock array fallbacks (`INITIAL_PRODUCTS` removed).
  - Subscribes to real-time database changes via `supabase.channel("realtime:products:artisan:...")` (`products.tsx:145`).
- **M6 Marketplace & Buyer Discovery (`DONE`)**:
  - `apps/mobile/app/(buyer)/index.tsx:210` performs live Supabase querying with filters for GI cluster, category, price range, and search query.
  - `index.tsx:650` implements side-by-side product comparison bottom sheet.
  - `apps/mobile/src/services/catalogSupabase.ts:327` queries `public_artisan_cards` database view (`20261027000006_views_and_analytics.sql:9`).
- **M7 B2B Linkage & Orders (`DONE`)**:
  - `apps/mobile/app/(buyer)/rfqs.tsx:50` and `opportunities.tsx:60` support RFQ creation and quote submission.
  - Real-time chat with message delivery in `messages.tsx:50` across buyer and artisan.
  - 6-stage order lifecycle (`enquiry` → `confirmed` → `in_production` → `ready_to_ship` → `shipped` → `delivered`) strictly enforced via `transition_order_status` RPC with buyer escrow release (`orders.tsx:374`).
- **M8 Learn and Improve Insights (`PARTIAL`)**:
  - `apps/mobile/app/(artisan)/insights.tsx:30-85` executes real queries against `orders` and `products` to calculate verified sales volume and conversion funnels.
  - *Gap*: `insights.tsx:173-242` contains hardcoded demand text (Score 84/100, +34% demand) and static benchmark ranges (₹2,800 - ₹3,600) rather than querying `demand_index` or `market_prices`.
- **M9 Foundation (`DONE`)**:
  - Supabase authentication with session persistence in `apps/mobile/src/stores/authStore.ts:50`.
  - Multilingual text-to-speech screen prompts via `SpeakScreenButton.tsx:20` using `expo-speech`.
  - Offline sync queue in `apps/mobile/src/services/outbox.ts:35` backed by AsyncStorage.
  - Consent capture recorded in `consent_records` (`20261101000011_database_alignment_and_storage.sql:38`).

### Additional Features (A1 – A11)
- **A1 Cooperative Bulk Orders (`MISSING`)**: No code, database schemas, or endpoints exist for splitting RFQ quantities across multiple artisans.
- **A2 Authenticity Passport (`PARTIAL`)**: `ProductQrModal.tsx:14` renders QR codes with deep links and GI proof verification pills, but audio greetings and "making-of" photo galleries are missing.
- **A3 "Ask Artifex" Voice Assistant (`MISSING`)**: Only prompt strings in `craft_extractor.py:82` exist; no interactive conversational voice UI.
- **A4 Festival & Demand Planner (`PARTIAL`)**: `CapacityCalendar.tsx:27` provides an interactive workshop capacity widget, and `20261027000003:266` defines `demand_index`, but no dedicated festival planner screen exists.
- **A5 Fair-Wage Transparency Badge (`DONE`)**: `PriceBreakdownCard.tsx:162` renders "Fair Wage Certified ✨" badge based on hourly wage threshold.
- **A6 Custom-Order Brief from Photo (`MISSING`)**: No CV model or screen for converting buyer photos into specification briefs.
- **A7 WhatsApp-First Sharing (`PARTIAL`)**: `products.tsx:862` renders WhatsApp share card with formatted text; Gupshup/Twilio automated API bots are stubs.
- **A8 Export-Readiness Helper (`MISSING`)**: No HS code classification or export documentation helper exists.
- **A9 Duplicate / Copy Detection (`DONE`)**: `services/ml/src/embeddings/clip_embedder.py:25` computes 512-dim visual embeddings; `moderation.py:4` flags listings with cosine similarity > 0.97 in the admin moderation dashboard.
- **A10 Measured Impact Dashboard (`MISSING`)**: No ESG or community impact tracking exists.
- **A11 AR Preview (`MISSING`)**: No 3D model viewers or AR QuickLook assets exist.

---

## 4. Repository Scan & Database Schema Anomalies

### Search for Keyword Markers (`MemoryDB`, `mock`, `TODO`, `FIXME`, `not implemented`)
- **`MemoryDB`**: `services/api/src/database.py:179` defines `MemoryDB` with in-memory dictionaries for all tables. Used in offline test mode and as silent fallbacks when direct database calls fail.
- **Catalog Category Fallback**: `services/api/src/routers/catalog.py:164` queries `client.table("craft_categories")`. The actual table in migrations is named `categories`. This query silently fails and falls back to `memory_db.categories.values()` (`catalog.py:171`).
- **Hardcoded Sample Data**:
  - `apps/mobile/app/(artisan)/image-studio.tsx:32`: `INITIAL_IMAGES` contains hardcoded Unsplash photos with synthetic $\Delta E$ and SSIM values.
  - `apps/mobile/app/(artisan)/insights.tsx:173-242`: Hardcoded demand metrics (84/100, +34% demand) and static regional pricing benchmarks.
- **Disabled Integration Stubs**:
  - `services/api/src/notifications/__init__.py:197`: Twilio SMS and Gupshup WhatsApp providers are stubbed interfaces that log warnings when keys are absent.
  - `services/api/src/config.py:57`: `PAYMENT_GATEWAY_ENABLED` and `ONDC_ENABLED` default to `False`.

### Database Schema Discrepancies
1. **Tables referenced in code missing from migrations**:
   - `craft_categories`: Referenced in `services/api/src/routers/catalog.py:164`. (Migration table is `categories`).
   - *(Note: `avatars` in `avatarService.ts` is a Supabase Storage bucket, and `public_artisan_cards` in `catalogSupabase.ts` is a database VIEW defined in `20261027000006_views_and_analytics.sql:9`)*.
2. **Tables in migrations not actively used in application code**:
   - `cost_sheets` (`20261027000002_core_tables.sql:182`): Pricing calculated on-the-fly.
   - `demand_index` (`20261027000003_marketplace_tables.sql:266`): Insights screen uses hardcoded text.
   - `device_tokens` (`20261027000003_marketplace_tables.sql:221`): Push notifications not wired.
   - `favorites` (`20261027000003_marketplace_tables.sql:176`): Buyer favorites UI not wired to table.
   - `feature_flags` (`20261101000011_database_alignment_and_storage.sql:135`): Managed in-memory.
   - `glossary` (`20261101000011_database_alignment_and_storage.sql:121`): Translations handled by AI provider.
   - `market_prices` (`20261027000002_core_tables.sql:226`): Uses static local benchmarks.
   - `model_registry` (`20261027000003_marketplace_tables.sql:281`): ML models loaded from disk.
   - `price_suggestions` (`20261027000002_core_tables.sql:203`): Suggestions not persisted.
   - `reviews` (`20261027000003_marketplace_tables.sql:190`): Review modal UI not wired to Supabase insert.
   - `translation_reviews` (`20261101000011_database_alignment_and_storage.sql:98`): Human review queue unlinked.
   - `user_reports` (`20261101000011_database_alignment_and_storage.sql:73`): Moderation reports queue unlinked.

---

## 5. Test Suite Execution & Claims vs. Reality

### Test Run Results
- **Mobile Unit & Integration Tests (`apps/mobile`)**:
  - Command: `npm test --prefix apps/mobile`
  - **Results**: **19 test suites passed, 137 tests passed, 0 failed, 0 skipped**.
  - TypeScript Typecheck (`tsc --noEmit`): Exited with code 0 (zero type errors).
- **Backend Tests (`services/api` & `services/ml`)**:
  - **Status**: **SKIPPED / UNEXECUTED**.
  - **Reason**: The Python virtual environments (`services/api/.venv`, `.venv-api`) were hardcoded to a missing host path (`C:\Users\kamali\anaconda3\python.exe`). The system Python 3.15 lacks test dependencies (`pytest`, `fastapi`, `cv2`), and sandbox network restrictions prevent downloading packages.

### Claims vs. Reality Audit

| Documentation Claim | Reality Found in Codebase |
| :--- | :--- |
| *"Overall Status: PASSED (GREEN) across all features"* | **Disproven**: 6 of 11 Additional features are completely missing, and 2 Main features (M1, M8) rely on partial or mocked frontend data. |
| *"No Git Repository Leftover: Verified zero .git"* | **Disproven**: Git version control history is active in the repository root. |
| *"Core API Pytest Suite: All 64 API tests passed"* | **Unconfirmed**: Python virtual environment points to missing Anaconda interpreter; tests could not be run. |
| *"Mobile Jest Test Suite: All 79 tests passed"* | **Superseded**: 137 tests across 19 suites exist and pass cleanly today. |
| *"Search p95 Latency: 42 ms on 5,000 seeded products"* | **Unconfirmed**: Migrations do not seed 5,000 products; no automated benchmark script confirms this latency SLA. |
| *"Fair Wage Pricing: Deterministic cost-plus + XGBoost SHAP"* | **Partially Disproven**: Mobile pricing uses deterministic cost-plus; SHAP explainability is not integrated into client. |
| *"Image Studio CPU Inference: 182 ms (INT8: 74 ms)"* | **Partially Disproven**: Mobile client does not invoke the backend inference pipeline; it displays static Unsplash sample images. |

---

## 6. Top 10 Gaps Ranked by Effort-to-Value

1. **Dynamic Cluster Demand & Pricing in Insights Screen**: Replace hardcoded demand index and pricing benchmarks with real queries to `demand_index` and `market_prices` tables (`apps/mobile/app/(artisan)/insights.tsx`, `services/api/src/routers/analytics.py`) — **Effort: Low**
2. **Fix Category Table Name Mismatch in Backend API**: Change `client.table("craft_categories")` to `client.table("categories")` to eliminate silent query failures and MemoryDB fallback (`services/api/src/routers/catalog.py`) — **Effort: Low**
3. **Connect Mobile Image Studio to Real AI Enhance Pipeline**: Replace `INITIAL_IMAGES` in `image-studio.tsx` with actual uploaded product images and dispatch them to `POST /v1/images/enhance` (`apps/mobile/app/(artisan)/image-studio.tsx`, `services/api/src/routers/image.py`) — **Effort: Medium**
4. **Wire CapacityCalendar into Festival/Seasonality Tab**: Connect the tested `CapacityCalendar.tsx` widget to a dedicated artisan production schedule and demand planner screen (`apps/mobile/app/(artisan)/insights.tsx`, `CapacityCalendar.tsx`) — **Effort: Low**
5. **Authenticity Passport Voice Greeting & Making-Of Gallery**: Add audio playback and making-of photo carousel into `ProductQrModal.tsx` (`apps/mobile/src/components/ProductQrModal.tsx`, `product-details.tsx`) — **Effort: Medium**
6. **Cooperative Bulk Order Splitting (Group RFQs)**: Implement logic and UI to allow large buyer RFQs to be divided across multiple cluster artisans (`apps/mobile/app/(buyer)/rfqs.tsx`, `services/api/src/routers/rfq.py`, `supabase/migrations/`) — **Effort: High**
7. **Custom Order Brief from Reference Photo**: Implement vision-based extraction of craft dimensions, materials, and style hints from buyer photos via Gemini Vision (`services/api/src/routers/ai.py`, `apps/mobile/app/(buyer)/rfqs.tsx`) — **Effort: Medium**
8. **Live SMS/WhatsApp Gateway Configuration**: Replace stubbed Twilio/Gupshup notification providers with production webhook secrets and verified credentials (`services/api/src/notifications/__init__.py`, `config.py`) — **Effort: Medium**
9. **Interactive "Ask Artifex" Voice Assistant**: Build a conversational voice Q&A assistant screen for low-literacy artisans (`apps/mobile/src/components/`, `services/api/src/routers/ai.py`) — **Effort: High**
10. **Export-Readiness Helper (HS Codes & Compliance)**: Add HS code classification and export compliance checklists for international wholesale buyers (`services/api/src/routers/catalog.py`, `apps/mobile/app/(artisan)/product-details.tsx`) — **Effort: Medium**
