# Artifex: System Architecture Specification

## 1. High-Level Architecture Overview

Artifex is built on a decoupled, asynchronous, offline-first architecture designed to withstand poor network connectivity and low-compute client devices while providing ML-assisted workflows.

```mermaid
graph TD
    subgraph Mobile ["Mobile App (React Native / Expo)"]
        UI["Text-Free UI & Voice Studio"]
        Store["Zustand State & TanStack Query"]
        Offline["SQLite Offline Draft & Sync Queue"]
        MediaCapt["expo-camera / expo-av"]
        TTS["expo-speech (Audio Prompts)"]
        UI --> Store
        Store --> Offline
        MediaCapt --> Offline
        Offline -.->|Background Sync| APISvc
        Store -->|REST / Realtime| APISvc
    end

    subgraph Backend ["Backend Services (Local Windows/Linux/macOS)"]
        APISvc["FastAPI API Service (:8000)<br/>- Auth Verification<br/>- Catalog & Drafts<br/>- Orders & Escrow<br/>- RFQ Workflow"]
        MLSvc["FastAPI ML Service (:8001)<br/>- In-Process Job Worker<br/>- Image Enhancement & Fidelity<br/>- ASR & IndicTrans2<br/>- LLM Storytelling<br/>- Explainable Pricing (XGBoost+SHAP)<br/>- Vector Embeddings (CLIP)"]
    end

    subgraph DB ["Supabase Ecosystem (Self-Hosted / Local)"]
        PG["PostgreSQL 15+<br/>- Tables & Relational Schema<br/>- pgvector (512-dim Embeddings)<br/>- Row Level Security (RLS)<br/>- pg_cron (Rollups & Jobs)"]
        Queue["Postgres Job Queue<br/>(ai_jobs table with SKIP LOCKED)"]
        Storage["Supabase Storage Buckets<br/>- artifex-media (photos)<br/>- artifex-audio (voice notes)<br/>- artifex-documents"]
        Realtime["Supabase Realtime WebSockets"]
    end

    APISvc -->|SQL / asyncpg| PG
    APISvc -->|Storage API| Storage
    APISvc -->|Enqueues Job| Queue
    MLSvc -->|Polls SKIP LOCKED| Queue
    MLSvc -->|Updates Draft & Metrics| PG
    MLSvc -->|Processed Media| Storage
    Realtime -->|Push Updates| Store
```

---

## 2. Component Specifications

### 2.1 Mobile Application (`apps/mobile`)
- **Framework**: React Native 0.74+ via Expo SDK 51+ (TypeScript in strict mode).
- **Navigation**: Expo Router (file-based routing, native tab bars, modal stacks).
- **Global State**: Zustand for lightweight local UI state and user profile/session caching.
- **Server Cache & Mutation**: TanStack Query (React Query v5) with optimistic updates and background refetching.
- **Offline Storage**:
  - `expo-sqlite`: Durable relational storage for offline product drafts, captured image paths, recorded audio paths, and pending sync actions.
  - `expo-secure-store`: Encrypted token storage for Supabase session JWTs.
- **Voice & Accessibility**:
  - `expo-av`: High-quality voice recording (AAC/m4a) with live volume metering.
  - `expo-speech`: Text-To-Speech playback in 11 Indian languages with configurable pitch and speech rate.
- **Internationalization**: `react-i18next` with modular JSON translation dictionaries for `en`, `hi`, `ta`, `te`, `kn`, `ml`, `mr`, `bn`, `gu`, `or`, `pa`.
- **Data Visualization**: `react-native-svg` and `victory-native` for accessible sales charts and pricing breakdown wheels.

### 2.2 Core API Service (`services/api`)
- **Runtime**: Python 3.11+ running FastAPI with asynchronous endpoints (`uvicorn`).
- **Configuration**: `pydantic-settings` reading from `.env` with fail-fast validation for mandatory keys (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`).
- **Authentication**: JWT token validation verifying signatures against Supabase Auth public key; role extraction (`artisan`, `buyer`, `admin`).
- **Database Access**: Direct async connection pool using `asyncpg` for low-latency batch queries and `supabase-py` for client SDK operations.
- **Job Dispatching**: Atomic transaction inserting jobs into the `ai_jobs` table in Postgres for asynchronous processing by the ML worker.
- **Rate Limiting**: In-memory token bucket rate limiting per IP and authenticated user ID.

### 2.3 ML Pipeline Service (`services/ml`)
- **Worker Pattern**: In-process background worker utilizing PostgreSQL `FOR UPDATE SKIP LOCKED` on the `ai_jobs` queue table. Guarantees exactly-once job execution without requiring Redis or Celery.
- **Image Pipeline**:
  - Input: Raw artisan photo from rural camera.
  - Enhancement: CLAHE (Contrast Limited Adaptive Histogram Equalization) and Zero-DCE deep curve enhancement.
  - Segmentation: `rembg` / lightweight U-Net for background normalization without halo artifacts.
  - Fidelity Guardrail:
    - Calculates Color Histogram Chi-Square distance between original and enhanced image.
    - Measures SSIM (Structural Similarity Index) and edge preservation via Sobel gradient variance.
    - If `delta_e > 12.0` or `ssim < 0.82`, enhancement is rejected and original image is preserved with warning flag.
- **Speech & Translation Pipeline**:
  - Input: Audio voice note recorded in artisan's native language.
  - ASR (Automatic Speech Recognition): `faster-whisper` and AI4Bharat `IndicWav2Vec` / `IndicConformer` models.
  - Translation: AI4Bharat `IndicTrans2` model converting regional text to English.
- **Storytelling & Metadata Generation**:
  - Multi-provider abstraction: Local Ollama instance (e.g. `llama3:8b`, `mistral`) OR Cloud LLM API (OpenAI / Gemini / Groq) via standard interface.
  - Generates: SEO-optimized title, cultural craft history, technical specifications (materials, technique, dimensions, care instructions).
- **Explainable Pricing Model**:
  - Input: Category, materials, weight, artisan hours, complexity rating, regional wage index.
  - Model: Trained XGBoost Regressor with Optuna hyperparameters.
  - Explainability: `shap.TreeExplainer` producing human-understandable cost contributions (base material, labor value, intricate detailing bonus, market adjustment).
- **Vector Search & Embeddings**:
  - Multimodal CLIP (`open_clip` ViT-B/32) generating 512-dimensional normalized embeddings for product images and textual descriptions.
  - Stored in Supabase `products.embedding` column with an `HNSW` vector index for sub-millisecond similarity search.

---

## 3. The 8-Step Artisan-to-Buyer Lifecycle Flow

```mermaid
flowchart TD
    subgraph Step1 ["1. Artisan Adds Product"]
        S1["Artisan captures photos & speaks product story in native Indic language (Offline-first)"]
    end

    subgraph Step2 ["2. AI Engine"]
        S2["CLAHE/Zero-DCE Image Enhancement with Fidelity Guardrail<br/>ASR Transcription & Translation<br/>Culturally Nuanced LLM Storytelling<br/>Explainable XGBoost/SHAP Pricing Engine"]
    end

    subgraph Step3 ["3. Backend / Data"]
        S3["FastAPI Core Service orchestrates Supabase Postgres,<br/>Storage buckets, SKIP LOCKED job queues, and 512-dim CLIP embeddings"]
    end

    subgraph Step4 ["4. Review / Edit"]
        S4["Artisan listens to audio playback, inspects before/after photos,<br/>reviews fair-wage price breakdown, and makes adjustments"]
    end

    subgraph Step5 ["5. Publish"]
        S5["Draft is published to the B2B catalog with verified GI tags,<br/>high-fidelity imagery, cultural provenance, and RLS protection"]
    end

    subgraph Step6 ["6. Buyer Discovery"]
        S6["B2B buyers discover authentic handmade crafts via pgvector<br/>semantic multimodal search and initiate RFQs for bulk orders"]
    end

    subgraph Step7 ["7. Order Flow"]
        S7["Milestone escrow deposits, automated WhatsApp/SMS logistics updates,<br/>and transparent order fulfillment tracking"]
    end

    subgraph Step8 ["8. Learn & Improve"]
        S8["Real-time artisan dashboard showing earnings, fair wage metrics,<br/>trending wholesale craft styles, and material cost optimization"]
    end

    Step1 --> Step2
    Step2 --> Step3
    Step3 --> Step4
    Step4 --> Step5
    Step5 --> Step6
    Step6 --> Step7
    Step7 --> Step8
```

---

## 4. Data Flow & Offline Sync Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Artisan as Artisan (Mobile App)
    participant SQLite as Local SQLite (Device)
    participant API as FastAPI API Service
    participant Supabase as Supabase DB & Storage
    participant ML as ML Worker Service

    Artisan->>SQLite: 1. Take photo & record voice note (Offline)
    Artisan->>SQLite: 2. Save local product draft
    Note over Artisan,SQLite: Device reconnects to network
    SQLite->>API: 3. Sync draft & upload media (signed URL)
    API->>Supabase: 4. Insert product (status: 'draft_processing')
    API->>Supabase: 5. Insert ai_job (type: 'full_catalog_pipeline')
    Supabase-->>ML: 6. Worker picks up job (SKIP LOCKED)
    ML->>ML: 7. Run Image Enhancement & Fidelity Check
    ML->>ML: 8. Run ASR & Translation
    ML->>ML: 9. Run LLM Storytelling & XGBoost Pricing
    ML->>Supabase: 10. Update product (status: 'ready_for_review')
    Supabase->>Artisan: 11. Realtime notification: "Your draft is ready"
    Artisan->>API: 12. Artisan reviews, edits price/text, approves
    API->>Supabase: 13. Publish product (status: 'published')
```

---

## 4. Security, Privacy & Consent

1. **Explicit AI Consent**: Prior to capturing any photo or voice recording, the artisan is presented with a clear visual consent dialog (with audio explanation in their language). A signed consent record is stored in `consent_records`.
2. **Minimal PII**: The system stores only essential artisan contact details. Buyer-artisan communications are proxied through in-app RFQ messaging.
3. **Signed URLs**: All raw and enhanced media stored in Supabase Storage buckets are private by default; temporary signed URLs (60-minute expiry) are generated for authorized views.
4. **Row Level Security (RLS)**: Enforced on all Supabase tables:
   - Artisans can only mutate their own products, drafts, and orders.
   - Buyers can view only published products and their own RFQs/orders.
   - Admin roles have full audit visibility.
