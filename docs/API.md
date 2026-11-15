# Artifex: API Specification

## 1. Overview & Conventions

The Artifex platform exposes two internal REST API services running locally:
- **Core API Service**: `http://localhost:8000/api/v1`
- **ML / AI Service**: `http://localhost:8001/api/v1`

### 1.1 Headers
All requests interacting with protected endpoints must supply:
```http
Authorization: Bearer <SUPABASE_USER_JWT>
Content-Type: application/json
Accept-Language: <RFC_5646_LANGUAGE_TAG> (e.g., 'hi-IN', 'ta-IN', 'en-US')
```

### 1.2 Standard Error Response Envelope
Every error response follows RFC 7807 problem details:
```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Product with ID '7f1d2c...' does not exist.",
    "details": {},
    "timestamp": "2026-10-26T14:20:00Z"
  }
}
```

---

## 2. Core API Endpoints (`services/api`)

### 2.1 Auth & Profiles
- `GET /api/v1/auth/me`
  - **Description**: Returns the profile of the authenticated user (artisan or buyer).
  - **Response 200**:
    ```json
    {
      "id": "uuid",
      "email": "user@example.com",
      "phone": "+919876543210",
      "role": "artisan",
      "name": "Lakshmi Devi",
      "language_preference": "hi",
      "craft_specialty": "Madhubani Painting",
      "region": "Madhubani, Bihar",
      "created_at": "2026-10-26T10:00:00Z"
    }
    ```
- `POST /api/v1/auth/consent`
  - **Description**: Records the artisan's informed consent for AI processing of photos and voice recordings.
  - **Request Body**:
    ```json
    {
      "consent_type": "ai_multimodal_processing",
      "granted": true,
      "language": "hi",
      "device_info": "Redmi 9A, Android 11"
    }
    ```
  - **Response 201**: `{ "status": "recorded", "id": "uuid" }`

### 2.2 Catalog & Product Lifecycle
- `GET /api/v1/catalog/products`
  - **Query Params**: `category`, `artisan_id`, `status` (`draft_processing`, `ready_for_review`, `published`, `archived`), `page`, `page_size`, `query`.
  - **Response 200**: List of products with images, price, craft details, and AI metadata.
- `POST /api/v1/catalog/products`
  - **Description**: Creates a new product draft (initiated locally or via synced offline record).
  - **Request Body**:
    ```json
    {
      "category_id": "uuid",
      "craft_type": "Madhubani Painting",
      "raw_image_url": "supabase://artifex-media/raw/img_01.jpg",
      "raw_audio_url": "supabase://artifex-audio/raw/rec_01.m4a",
      "artisan_language": "hi",
      "estimated_hours": 12.5,
      "material_cost": 350.00
    }
    ```
  - **Response 202 Accepted**: Returns created draft ID and triggers asynchronous `ai_jobs` entry.
- `GET /api/v1/catalog/products/{id}`
  - **Description**: Fetches single product detail with original vs enhanced image comparisons, transcription, explainable price breakdown, and audit info.
- `POST /api/v1/catalog/products/{id}/approve`
  - **Description**: Artisan approves AI draft after reviewing/editing text and price. Sets status to `published`.
  - **Request Body**:
    ```json
    {
      "final_title": "Handmade Madhubani Tree of Life Stole",
      "final_description": "Natural dye folk art on pure Tussar silk.",
      "final_price": 1850.00,
      "use_enhanced_image": true
    }
    ```
  - **Response 200**: `{ "status": "published", "id": "uuid" }`
- `POST /api/v1/catalog/products/{id}/reject`
  - **Description**: Artisan rejects AI draft or specific components (e.g. reverts to original photo).
- `POST /api/v1/catalog/upload-url`
  - **Description**: Generates signed Supabase upload URLs for direct client-to-storage media uploads.

### 2.3 RFQ (Requests For Quotation) & B2B Wholesale
- `GET /api/v1/rfq`
  - **Description**: Returns open RFQs relevant to the artisan's craft or posted by the buyer.
- `POST /api/v1/rfq`
  - **Description**: Buyer posts a bulk purchase request (e.g. 100 units of Dhokra brass figurines).
- `POST /api/v1/rfq/{id}/bid`
  - **Description**: Artisan submits a voice-guided or text quotation for an RFQ.

### 2.4 Orders & Transactions
- `GET /api/v1/orders`
  - **Description**: Lists user orders with payment status, delivery milestones, and tracking.
- `POST /api/v1/orders`
  - **Description**: Creates an order with escrow protection.

---

## 3. ML Service Endpoints (`services/ml`)

- `POST /api/v1/ml/enhance-image`
  - **Request Body**: `{ "image_url": "...", "target_fidelity_threshold": 0.85 }`
  - **Response**: `{ "enhanced_url": "...", "ssim": 0.91, "delta_e": 4.2, "fidelity_passed": true, "model": "Zero-DCE+CLAHE_v2" }`
- `POST /api/v1/ml/transcribe-audio`
  - **Request Body**: `{ "audio_url": "...", "source_language": "hi" }`
  - **Response**: `{ "raw_transcript": "...", "english_translation": "...", "confidence": 0.94 }`
- `POST /api/v1/ml/pricing-recommendation`
  - **Request Body**: `{ "craft_type": "...", "hours": 14, "material_cost": 400, "dimensions": { "width": 50, "height": 180, "unit": "cm" } }`
  - **Response**:
    ```json
    {
      "recommended_price": 1890.00,
      "confidence": 0.91,
      "breakdown": {
        "material_cost": 400.00,
        "labor_cost": 1120.00,
        "complexity_premium": 220.00,
        "market_adjustment": 150.00
      },
      "wholesale_tiers": [
        { "min_units": 10, "discount_pct": 12, "unit_price": 1660.00 },
        { "min_units": 50, "discount_pct": 20, "unit_price": 1510.00 }
      ],
      "shap_contributions": [
        { "feature": "artisan_hours", "impact": "+560 INR", "description": "14 hours of intricate detailing" },
        { "feature": "craft_cluster", "impact": "+150 INR", "description": "Authentic Madhubani GI prestige" }
      ]
    }
    ```
- `POST /api/v1/ml/generate-embedding`
  - **Request Body**: `{ "text": "...", "image_url": "..." }`
  - **Response**: `{ "embedding": [0.012, -0.045, ...], "dimensions": 512 }`
- `GET /health`
  - **Response**: `{ "status": "healthy", "service": "artifex-ml", "version": "1.0.0" }`
