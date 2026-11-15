# Artifex: Data Dictionary & Database Architecture Specification

> **Phase 2 Database Specification (Supabase)**  
> **Schema Revision:** 2026.10.27  
> **Target Engine:** PostgreSQL 15+ / Supabase  
> **Extensions:** `pgcrypto`, `pg_trgm`, `unaccent`, `vector` (pgvector), `pg_cron`

---

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    auth_users ||--|| profiles : "id = auth.users.id"
    profiles ||--o| artisan_profiles : "profile_id"
    profiles ||--o| buyer_profiles : "profile_id"
    profiles ||--o{ products : "artisan_id"
    categories ||--o{ categories : "parent_id"
    categories ||--o{ products : "category_id"
    categories ||--o{ market_prices : "category_id"
    categories ||--o{ rfqs : "category_id"
    categories ||--o{ demand_index : "category_id"

    products ||--o{ product_images : "product_id"
    products ||--o{ voice_notes : "product_id"
    products ||--o{ cost_sheets : "product_id"
    products ||--o{ price_suggestions : "product_id"
    cost_sheets ||--o| price_suggestions : "cost_sheet_id"
    products ||--o{ favorites : "product_id"
    products ||--o{ order_items : "product_id"

    profiles ||--o{ ai_jobs : "user_id"
    profiles ||--o{ rfqs : "buyer_id"
    rfqs ||--o{ rfq_quotes : "rfq_id"
    profiles ||--o{ rfq_quotes : "artisan_id"

    profiles ||--o{ conversations : "buyer_id / artisan_id"
    conversations ||--o{ messages : "conversation_id"
    profiles ||--o{ messages : "sender_id"

    profiles ||--o{ orders : "buyer_id"
    profiles ||--o{ orders : "artisan_id"
    rfqs ||--o| orders : "rfq_id"
    orders ||--o{ order_items : "order_id"
    orders ||--o{ order_events : "order_id"
    orders ||--o| reviews : "order_id"

    profiles ||--o{ favorites : "user_id"
    profiles ||--o{ notifications : "user_id"
    profiles ||--o{ device_tokens : "user_id"
    profiles ||--o{ events : "user_id"
    profiles ||--o{ audit_log : "actor_id"
```

---

## 2. PostgreSQL Custom ENUM Types

| ENUM Name | Values | Description |
|---|---|---|
| `user_role` | `'artisan'`, `'buyer'`, `'admin'` | Core identity role determining app persona and permissions |
| `buyer_type` | `'retailer'`, `'wholesaler'`, `'exporter'`, `'individual'` | B2B buyer classification for volume pricing tiers |
| `product_status` | `'draft'`, `'pending_review'`, `'published'`, `'archived'` | Product lifecycle status for catalog visibility |
| `order_status` | `'enquiry'`, `'negotiation'`, `'confirmed'`, `'in_production'`, `'ready_to_ship'`, `'shipped'`, `'delivered'`, `'cancelled'` | End-to-end B2B and direct order lifecycle stages |
| `rfq_status` | `'open'`, `'quoted'`, `'accepted'`, `'closed'`, `'expired'` | Request for quotation workflow statuses |
| `ai_job_type` | `'image_enhance'`, `'asr'`, `'translate'`, `'describe'`, `'price'`, `'embed'`, `'insights'` | Background AI pipeline job classification |
| `ai_job_status` | `'queued'`, `'running'`, `'succeeded'`, `'failed'`, `'cancelled'` | Asynchronous worker queue states |

---

## 3. Data Dictionary: All 27 Core Tables

### 3.1 `profiles`
Links directly to Supabase Auth (`auth.users`), housing user identification, location, and consent flags.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, References `auth.users(id)` ON DELETE CASCADE | Unique user ID matching auth identity |
| `role` | `user_role` | NOT NULL, DEFAULT `'artisan'` | Role classification |
| `full_name` | `text` | NOT NULL | User's legal / display name |
| `phone` | `text` | NULL | Contact mobile number |
| `preferred_language` | `text` | NOT NULL, DEFAULT `'hi'` | Preferred ISO language code (`hi`, `en`, `ta`, `kn`) |
| `avatar_url` | `text` | NULL | Public avatar storage URL |
| `state` | `text` | NULL | State of residence / craft hub |
| `district` | `text` | NULL | Administrative district |
| `pincode` | `text` | NULL | 6-digit postal code |
| `onboarding_done` | `boolean` | NOT NULL, DEFAULT `false` | True when mandatory onboarding steps are complete |
| `consent_ai_at` | `timestamptz` | NULL | Timestamp of informed AI consent |
| `analytics_opt_out` | `boolean` | NOT NULL, DEFAULT `false` | User telemetry opt-out choice |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp updated via trigger |

### 3.2 `artisan_profiles`
Artisanal craft specialties, geographical clusters, awards, and heritage stories.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Primary key |
| `profile_id` | `uuid` | NOT NULL, UNIQUE, FK -> `profiles(id)` ON DELETE CASCADE | Profile association |
| `craft_type` | `text` | NULL | e.g. "Madhubani Painting", "Kanchipuram Silk" |
| `craft_cluster` | `text` | NULL | e.g. "Channapatna GI Cluster", "Ranti-Jitwarpur" |
| `years_experience` | `integer` | NOT NULL, DEFAULT `0`, CHECK (`>= 0`) | Years practicing craft |
| `bio` | `jsonb` | NOT NULL, DEFAULT `'{"en": ""}'` | Multilingual artisan biography `{lang: text}` |
| `story_audio_path` | `text` | NULL | Supabase Storage path to artisan voice story |
| `verified` | `boolean` | NOT NULL, DEFAULT `false` | Physical or cooperative verified status |
| `rating_avg` | `numeric(3,2)`| NOT NULL, DEFAULT `0.00`, CHECK (`0.00-5.00`) | Aggregated buyer review rating |
| `rating_count` | `integer` | NOT NULL, DEFAULT `0`, CHECK (`>= 0`) | Total number of ratings received |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.3 `buyer_profiles`
Commercial B2B buyer profiles, business registrations, and procurement interests.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Primary key |
| `profile_id` | `uuid` | NOT NULL, UNIQUE, FK -> `profiles(id)` ON DELETE CASCADE | Associated profile |
| `business_name` | `text` | NULL | Registered trading or retail entity name |
| `buyer_type` | `buyer_type` | NOT NULL, DEFAULT `'individual'` | Classification (`retailer`, `wholesaler`, `exporter`, `individual`) |
| `gst_number` | `text` | NULL | Optional 15-digit Indian GSTIN |
| `city` | `text` | NULL | Operating city / country |
| `interests` | `text[]` | NOT NULL, DEFAULT `ARRAY[]` | Array of craft category interests |
| `monthly_volume_band`| `text` | NULL | Sourcing volume band (e.g. "INR 25L - 50L") |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.4 `categories`
Hierarchical Indian craft taxonomy with localized names and representative material lists.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Category identifier |
| `slug` | `text` | NOT NULL, UNIQUE | URL-safe slug (e.g. `pottery`, `handloom-textiles`) |
| `name` | `jsonb` | NOT NULL, DEFAULT `'{"en": ""}'` | Localized name dictionary `{lang: text}` |
| `parent_id` | `uuid` | FK -> `categories(id)` ON DELETE SET NULL | Parent category for sub-crafts |
| `icon` | `text` | NULL | Icon name for low-literacy mobile navigation |
| `typical_materials`| `text[]` | NOT NULL, DEFAULT `ARRAY[]` | Characteristic raw materials used |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.5 `products`
Central craft catalog entity with 512-dim multimodal CLIP embeddings and auto-computed `tsvector`.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Product unique identifier |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Owning artisan |
| `category_id` | `uuid` | NOT NULL, FK -> `categories(id)` | Craft category |
| `status` | `product_status`| NOT NULL, DEFAULT `'draft'` | Lifecycle status (`draft`, `pending_review`, `published`, `archived`) |
| `title` | `jsonb` | NOT NULL, DEFAULT `'{"en": ""}'` | Multilingual titles `{lang: text}` |
| `description` | `jsonb` | NOT NULL, DEFAULT `'{"en": ""}'` | Multilingual product descriptions |
| `craft_story` | `jsonb` | DEFAULT `'{"en": ""}'` | Heritage and cultural provenance narrative |
| `tags` | `text[]` | NOT NULL, DEFAULT `ARRAY[]` | Craft, cluster, and material tags |
| `attributes` | `jsonb` | NOT NULL, DEFAULT `{}` | Structured attributes: `{material, size, weight_g, colour, technique, use}` |
| `price_inr` | `numeric(12,2)`| NOT NULL, DEFAULT `0.00`, CHECK (`>= 0`) | Selling price in Indian Rupees |
| `moq` | `integer` | NOT NULL, DEFAULT `1`, CHECK (`>= 1`) | Minimum Order Quantity |
| `stock_qty` | `integer` | NOT NULL, DEFAULT `0`, CHECK (`>= 0`) | Available stock units |
| `lead_time_days` | `integer` | NOT NULL, DEFAULT `7`, CHECK (`>= 0`) | Production lead time in days |
| `source_language` | `text` | NOT NULL, DEFAULT `'hi'` | Language in which artisan initially spoke / wrote |
| `ai_generated` | `boolean` | NOT NULL, DEFAULT `false` | Flag if metadata was synthesized by AI |
| `ai_confidence` | `numeric(4,3)`| CHECK (`0.0 - 1.0`) | Pipeline confidence score |
| `embedding` | `vector(512)` | NULL | 512-dimensional multimodal CLIP vector |
| `search_tsv` | `tsvector` | NULL | Full-text lexical search vector (computed via trigger) |
| `published_at` | `timestamptz` | NULL | Date and time catalog listing went live |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.6 `product_images`
Original photos, enhanced assets, and visual quality guardrail metrics.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Image record ID |
| `product_id` | `uuid` | NOT NULL, FK -> `products(id)` ON DELETE CASCADE | Associated product |
| `original_path` | `text` | NOT NULL | Path in private `product-originals` bucket |
| `enhanced_path` | `text` | NULL | Path in public `product-enhanced` bucket |
| `thumb_path` | `text` | NULL | Path in public `product-thumbs` bucket |
| `position` | `integer` | NOT NULL, DEFAULT `0` | Display gallery ordering index |
| `is_primary` | `boolean` | NOT NULL, DEFAULT `false` | True for primary cover image |
| `enhancement_meta`| `jsonb` | NOT NULL, DEFAULT `{}` | Metrics: `{steps, psnr, ssim, delta_e, clip_sim, guardrail_passed, model_versions}` |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.7 `voice_notes`
Artisan voice recordings, Indic speech recognition (ASR) transcripts, and translations.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Voice note identifier |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Recording artisan |
| `product_id` | `uuid` | FK -> `products(id)` ON DELETE SET NULL | Associated product (if attached) |
| `audio_path` | `text` | NOT NULL | Storage path in private `voice-notes` bucket |
| `duration_s` | `numeric(6,2)`| CHECK (`>= 0`) | Audio duration in seconds |
| `detected_language`| `text` | NULL | Detected ISO language code (`hi`, `ta`, `kn`, etc.) |
| `transcript` | `text` | NULL | Raw ASR transcription |
| `asr_confidence` | `numeric(4,3)`| CHECK (`0.0 - 1.0`) | Model transcription confidence score |
| `asr_model` | `text` | NULL | e.g. "IndicWhisper-LargeV3" |
| `translations` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Multilingual translations `{lang: text}` |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.8 `cost_sheets`
Transparent fair wage breakdown, material expenses, craft labor hours, and margin settings.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Cost sheet identifier |
| `product_id` | `uuid` | NOT NULL, FK -> `products(id)` ON DELETE CASCADE | Target product |
| `materials` | `jsonb[]` | NOT NULL, DEFAULT `ARRAY[]` | Material items: `[{name, qty, unit, unit_cost}]` |
| `material_cost` | `numeric(12,2)`| NOT NULL, DEFAULT `0.00` | Aggregated raw material cost |
| `labour_hours` | `numeric(6,2)`| NOT NULL, DEFAULT `0.00` | Estimated crafting hours |
| `labour_rate_hr`| `numeric(10,2)`| NOT NULL, DEFAULT `0.00` | Fair hourly artisan wage benchmark |
| `skill_level` | `integer` | CHECK (`1 - 5`) | Artisan craft skill band |
| `packaging_cost`| `numeric(10,2)`| NOT NULL, DEFAULT `0.00` | Packaging materials cost |
| `delivery_cost` | `numeric(10,2)`| NOT NULL, DEFAULT `0.00` | Cluster transit / logistics cost |
| `desired_margin_pct`| `numeric(5,2)`| NOT NULL, DEFAULT `20.00` | Artisan target gross margin percentage |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.9 `price_suggestions`
Explainable ML price recommendations with regional benchmarks and market comparables.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Recommendation identifier |
| `product_id` | `uuid` | NOT NULL, FK -> `products(id)` ON DELETE CASCADE | Product |
| `cost_sheet_id`| `uuid` | FK -> `cost_sheets(id)` ON DELETE SET NULL | Basis cost sheet |
| `suggested_price`| `numeric(12,2)`| NOT NULL | Recommended retail price in INR |
| `price_low` | `numeric(12,2)`| NULL | Recommended minimum wholesale price |
| `price_high` | `numeric(12,2)`| NULL | Recommended premium export price |
| `breakdown` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Component breakdown (labor, materials, premium) |
| `market_comparables`| `jsonb`| NOT NULL, DEFAULT `'[]'` | List of similar marketplace benchmarks |
| `explanation` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Human-readable explanation in artisan's language |
| `model_version` | `text` | NULL | e.g. "ArtisanPrice-XGBoost-v1.8" |
| `accepted` | `boolean` | NOT NULL, DEFAULT `false` | Whether artisan accepted the AI suggestion |
| `final_price` | `numeric(12,2)`| NULL | Final price confirmed by artisan |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.10 `market_prices`
Benchmark raw material and commodity prices across Indian craft clusters (`source='seed_synthetic'`).
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Primary key |
| `category_id` | `uuid` | NOT NULL, FK -> `categories(id)` | Associated craft category |
| `material` | `text` | NOT NULL | Material name (e.g. "Pure Mulberry Silk Yarn") |
| `region` | `text` | NOT NULL | Region / state (e.g. "Kanchipuram, Tamil Nadu") |
| `price_inr` | `numeric(12,2)`| NOT NULL, CHECK (`>= 0`) | Benchmark price in INR |
| `unit` | `text` | NOT NULL | Unit of measure (`kg`, `meter`, `gram`, `piece`) |
| `source` | `text` | NOT NULL | Source attribution (`seed_synthetic`, `govt_portal`) |
| `source_url` | `text` | NULL | Citation reference link |
| `observed_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Observation timestamp |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.11 `ai_jobs` (Asynchronous Job Queue)
PostgreSQL transactional worker queue replacing Redis/Celery via `claim_next_job` (`FOR UPDATE SKIP LOCKED`).
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Job unique identifier |
| `user_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Requesting artisan or admin |
| `type` | `ai_job_type` | NOT NULL | Job type (`image_enhance`, `asr`, `translate`, `describe`, `price`, `embed`, `insights`) |
| `status` | `ai_job_status`| NOT NULL, DEFAULT `'queued'` | State (`queued`, `running`, `succeeded`, `failed`, `cancelled`) |
| `priority` | `integer` | NOT NULL, DEFAULT `0` | Higher integer indicates higher priority |
| `input` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Input parameters (asset URLs, prompt, config) |
| `output` | `jsonb` | NULL | Worker output payload |
| `model_name` | `text` | NULL | Model identifier |
| `model_version`| `text` | NULL | Model release version |
| `confidence` | `numeric(4,3)`| CHECK (`0.0 - 1.0`) | Model execution confidence |
| `latency_ms` | `integer` | CHECK (`>= 0`) | Execution duration in milliseconds |
| `attempts` | `integer` | NOT NULL, DEFAULT `0` | Retry attempt counter |
| `max_attempts` | `integer` | NOT NULL, DEFAULT `3` | Maximum allowed execution attempts |
| `locked_at` | `timestamptz` | NULL | Timestamp worker locked job |
| `locked_by` | `text` | NULL | Worker instance hostname / worker ID |
| `error` | `text` | NULL | Error diagnostics / trace if failed |
| `trace_id` | `text` | NULL | Distributed trace / telemetry correlation ID |
| `run_after` | `timestamptz` | NOT NULL, DEFAULT `now()` | Execution window (supports exponential backoff) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Enqueued timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.12 `rfqs`
B2B Request For Quotation inquiries issued by buyers for custom or bulk orders.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | RFQ identifier |
| `buyer_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Issuing buyer |
| `category_id` | `uuid` | NOT NULL, FK -> `categories(id)` | Target craft category |
| `title` | `text` | NOT NULL | Inquiry summary |
| `spec` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Technical specs, dimensions, material preferences |
| `qty` | `integer` | NOT NULL, CHECK (`> 0`) | Target order quantity |
| `target_price` | `numeric(12,2)`| CHECK (`>= 0`) | Target unit price in INR |
| `needed_by` | `date` | NULL | Delivery deadline date |
| `status` | `rfq_status` | NOT NULL, DEFAULT `'open'` | Status (`open`, `quoted`, `accepted`, `closed`, `expired`) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.13 `rfq_quotes`
Proposals and bids submitted by certified artisans in response to open RFQs.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Quote identifier |
| `rfq_id` | `uuid` | NOT NULL, FK -> `rfqs(id)` ON DELETE CASCADE | Associated RFQ |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Quoting artisan |
| `product_id` | `uuid` | FK -> `products(id)` ON DELETE SET NULL | Reference product in artisan catalog |
| `unit_price` | `numeric(12,2)`| NOT NULL, CHECK (`>= 0`) | Proposed unit price in INR |
| `qty` | `integer` | NOT NULL, CHECK (`> 0`) | Proposed batch quantity |
| `lead_time_days`| `integer` | NOT NULL, CHECK (`>= 0`) | Production turnaround in days |
| `note` | `text` | NULL | Artisan message or material clarifications |
| `status` | `text` | NOT NULL, DEFAULT `'submitted'` | Status (`submitted`, `accepted`, `rejected`) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.14 `conversations`
Direct chat threads between buyers and artisans regarding catalog products or RFQs.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Conversation identifier |
| `buyer_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Participating buyer |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Participating artisan |
| `product_id` | `uuid` | FK -> `products(id)` ON DELETE SET NULL | Associated product inquiry |
| `rfq_id` | `uuid` | FK -> `rfqs(id)` ON DELETE SET NULL | Associated RFQ negotiation |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.15 `messages`
Individual chat messages supporting bidirectional translation and voice notes.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Message identifier |
| `conversation_id`| `uuid` | NOT NULL, FK -> `conversations(id)` ON DELETE CASCADE | Thread association |
| `sender_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Author of message |
| `body` | `text` | NULL | Text content |
| `original_lang`| `text` | NOT NULL, DEFAULT `'en'` | Author's original language |
| `translations` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Auto-translated text `{lang: text}` |
| `audio_path` | `text` | NULL | Storage path in `chat-media` bucket if voice message |
| `read_at` | `timestamptz` | NULL | Read receipt timestamp |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.16 `orders`
Commercial orders with shipping, escrow, and milestone tracking.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Order identifier |
| `buyer_id` | `uuid` | NOT NULL, FK -> `profiles(id)` | Purchasing buyer |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` | Selling artisan |
| `rfq_id` | `uuid` | FK -> `rfqs(id)` ON DELETE SET NULL | Source RFQ (if custom B2B order) |
| `status` | `order_status` | NOT NULL, DEFAULT `'enquiry'` | Order state |
| `subtotal` | `numeric(12,2)`| NOT NULL, DEFAULT `0.00` | Items total in INR |
| `shipping` | `numeric(12,2)`| NOT NULL, DEFAULT `0.00` | Logistics fee in INR |
| `total` | `numeric(12,2)`| NOT NULL, DEFAULT `0.00` | Final payable total in INR |
| `ship_address` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Delivery address |
| `tracking_no` | `text` | NULL | Courier tracking number |
| `carrier` | `text` | NULL | Logistics carrier name |
| `expected_delivery`| `date` | NULL | Estimated arrival date |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.17 `order_items`
Line items within an order.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Line item identifier |
| `order_id` | `uuid` | NOT NULL, FK -> `orders(id)` ON DELETE CASCADE | Order association |
| `product_id` | `uuid` | NOT NULL, FK -> `products(id)` | Purchased product |
| `qty` | `integer` | NOT NULL, CHECK (`> 0`) | Units ordered |
| `unit_price` | `numeric(12,2)`| NOT NULL, CHECK (`>= 0`) | Unit price locked at time of order |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.18 `order_events`
Audit trail of milestone transitions and order history (auto-populated by trigger).
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Event identifier |
| `order_id` | `uuid` | NOT NULL, FK -> `orders(id)` ON DELETE CASCADE | Associated order |
| `status` | `order_status` | NOT NULL | Milestone status reached |
| `note` | `text` | NULL | Status update note |
| `actor_id` | `uuid` | FK -> `profiles(id)` ON DELETE SET NULL | User who triggered the update |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Event timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.19 `favorites`
Saved products bookmarked by buyers.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | User bookmarking product |
| `product_id` | `uuid` | NOT NULL, FK -> `products(id)` ON DELETE CASCADE | Bookmarked product |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

*Constraint:* `UNIQUE (user_id, product_id)`

### 3.20 `reviews`
Verified buyer ratings and reviews following order delivery.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Review identifier |
| `order_id` | `uuid` | NOT NULL, FK -> `orders(id)` ON DELETE CASCADE | Delivered order |
| `buyer_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Reviewer |
| `artisan_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Artisan reviewed |
| `rating` | `integer` | NOT NULL, CHECK (`1 - 5`) | Star rating |
| `comment` | `text` | NULL | Written feedback |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.21 `notifications`
In-app notifications and alerts (auto-populated by order status change triggers).
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Notification identifier |
| `user_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | Recipient |
| `type` | `text` | NOT NULL | Type (e.g. `'order_status_updated'`, `'rfq_bid_received'`) |
| `payload` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Notification metadata and deep-links |
| `read_at` | `timestamptz` | NULL | Read receipt timestamp |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.22 `device_tokens`
Expo push notification tokens for mobile alerts.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Token record ID |
| `user_id` | `uuid` | NOT NULL, FK -> `profiles(id)` ON DELETE CASCADE | User |
| `token` | `text` | NOT NULL | Expo Push Token string |
| `platform` | `text` | NOT NULL | Platform (`android`, `ios`, `web`) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

*Constraint:* `UNIQUE (user_id, token)`

### 3.23 `opportunities`
Curated government schemes, craft exhibitions, and international trade fair openings.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Identifier |
| `title` | `jsonb` | NOT NULL, DEFAULT `'{"en": ""}'` | Opportunity title `{lang: text}` |
| `kind` | `text` | NOT NULL, CHECK (`'scheme'`, `'marketplace'`, `'exhibition'`) | Category |
| `url` | `text` | NULL | Official application URL |
| `region` | `text` | NULL | Regional scope |
| `deadline` | `date` | NULL | Application cutoff date |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.24 `events`
First-party immutable telemetry and audit stream.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Event ID |
| `user_id` | `uuid` | FK -> `profiles(id)` ON DELETE SET NULL | User (if authenticated) |
| `session_id` | `text` | NULL | Client session identifier |
| `name` | `text` | NOT NULL | Event name (e.g. `'search_performed'`, `'product_viewed'`) |
| `props` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Event properties and payload |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp |

### 3.25 `demand_index`
Weekly craft category interest scores aggregated by state.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Record ID |
| `category_id` | `uuid` | NOT NULL, FK -> `categories(id)` | Craft category |
| `week` | `date` | NOT NULL | Week beginning date |
| `state` | `text` | NOT NULL | Indian state / demand region |
| `score` | `numeric(5,2)`| NOT NULL, CHECK (`>= 0`) | Relative demand score (0.00 - 100.00) |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.26 `model_registry`
Auditable registry of production ML model deployments and performance metrics.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Primary key |
| `name` | `text` | NOT NULL | Model name (e.g. `CLIP-ViT-B-32-IndicCraft`) |
| `version` | `text` | NOT NULL | Semantic release version |
| `stage` | `text` | NOT NULL | Deployment stage (`production`, `staging`, `shadow`) |
| `metrics` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Evaluated metrics (PSNR, WER, R2, Top-1) |
| `mlflow_run_id`| `text` | NULL | MLflow tracking run identifier |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Trigger updated timestamp |

### 3.27 `audit_log`
Immutable administrative ledger tracking system actions and entity diffs.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Audit log identifier |
| `actor_id` | `uuid` | FK -> `profiles(id)` ON DELETE SET NULL | Performing user / admin |
| `action` | `text` | NOT NULL | Operation (e.g. `'VERIFY_ARTISAN'`, `'CANCEL_ORDER'`) |
| `entity` | `text` | NOT NULL | Affected table name |
| `entity_id` | `uuid` | NULL | Affected record primary key |
| `diff` | `jsonb` | NULL | JSON diff showing previous and new states |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Action timestamp |

---

## 4. Database Indexing Matrix

| Table | Index Name | Type | Columns / Expression | Purpose |
|---|---|---|---|---|
| `products` | `idx_products_search_tsv` | GIN | `search_tsv` | Fast lexical full-text search across all languages |
| `products` | `idx_products_tags` | GIN | `tags` | Array intersection filtering for crafts, materials |
| `products` | `idx_products_title_en_trgm` | GIN | `(title->>'en') gin_trgm_ops` | Typo-tolerant trigram search on English titles |
| `products` | `idx_products_title_hi_trgm` | GIN | `(title->>'hi') gin_trgm_ops` | Typo-tolerant trigram search on Hindi titles |
| `products` | `idx_products_embedding_hnsw` | HNSW | `embedding vector_cosine_ops` (m=16, ef=64) | Sub-millisecond multimodal CLIP similarity search |
| `products` | `idx_products_status_category_price` | BTree | `(status, category_id, price_inr)` | Faceted catalog browsing and price filtering |
| `products` | `idx_products_artisan_id` | BTree | `artisan_id` | Artisan catalog management queries |
| `ai_jobs` | `idx_ai_jobs_status_run_after_priority`| BTree | `(status, run_after, priority)` | Queue worker polling index |
| `ai_jobs` | `idx_ai_jobs_claim_queue` | BTree Partial | `(priority DESC, run_after ASC, created_at ASC) WHERE status = 'queued'` | Dedicated high-speed index for `FOR UPDATE SKIP LOCKED` claims |
| `orders` | `idx_orders_status` | BTree | `status` | Order pipeline stage monitoring |
| `orders` | `idx_orders_buyer_id` | BTree | `buyer_id` | Buyer purchase history |
| `orders` | `idx_orders_artisan_id` | BTree | `artisan_id` | Artisan fulfillment portal |

---

## 5. Row Level Security (RLS) Policy Matrix

| Table | SELECT Policy | INSERT Policy | UPDATE Policy | DELETE Policy |
|---|---|---|---|---|
| `profiles` | Own profile (`auth.uid() = id`) OR Admin | Own profile OR Admin | Own profile OR Admin | Admin only |
| `artisan_profiles`| Own OR Buyers/Admins (`role IN ('buyer', 'admin')`) | Own profile OR Admin | Own profile OR Admin | Admin only |
| `buyer_profiles` | Own profile OR Admin | Own profile OR Admin | Own profile OR Admin | Admin only |
| `categories` | Public (All users) | Admin only | Admin only | Admin only |
| `products` | Status `'published'` OR Artisan owner OR Admin | Artisan owner (`role = 'artisan'`) | Artisan owner OR Admin | Artisan owner OR Admin |
| `product_images` | Published product image OR Product owner OR Admin | Product owner OR Admin | Product owner OR Admin | Product owner OR Admin |
| `voice_notes` | Artisan owner OR Admin | Artisan owner OR Admin | Artisan owner OR Admin | Artisan owner OR Admin |
| `cost_sheets` | Product owner OR Admin (Hidden from buyers) | Product owner OR Admin | Product owner OR Admin | Product owner OR Admin |
| `price_suggestions`| Product owner OR Admin | Admin / Service Role | Product owner OR Admin | Admin only |
| `market_prices` | Public (All users) | Admin only | Admin only | Admin only |
| `ai_jobs` | Job owner OR Admin (Hidden from buyers) | Job owner OR Admin | Service role (`claim_next_job`) | Admin only |
| `rfqs` | Issuing buyer OR Open RFQs by artisans OR Admin | Buyers only | Issuing buyer OR Admin | Issuing buyer OR Admin |
| `rfq_quotes` | Quoting artisan OR Issuing RFQ buyer OR Admin | Artisans only | Quoting artisan OR Admin | Quoting artisan OR Admin |
| `conversations` | Conversation participants (buyer/artisan) OR Admin | Participants only | Admin only | Admin only |
| `messages` | Conversation participants OR Admin | Conversation participants only | Sender only | Sender only |
| `orders` | Order participants (buyer/artisan) OR Admin | Buyers only | Order participants OR Admin | Admin only |
| `order_items` | Order participants OR Admin | Order buyer only | Admin only | Admin only |
| `order_events` | Order participants OR Admin | Trigger / Participants | Admin only | Admin only |
| `favorites` | Owner only (`user_id = auth.uid()`) | Owner only | Owner only | Owner only |
| `reviews` | Public (All users) | Order buyer (`status = 'delivered'`) | Author OR Admin | Admin only |
| `notifications` | Recipient owner (`user_id = auth.uid()`) | Trigger / System | Recipient owner | Recipient owner |
| `device_tokens` | Token owner (`user_id = auth.uid()`) | Token owner | Token owner | Token owner |
| `opportunities` | Public / Authenticated | Admin only | Admin only | Admin only |
| `events` | Admin only | All users / Anonymous | None (Immutable) | None (Purged via cron) |
| `demand_index` | Authenticated users | Admin only | Admin only | Admin only |
| `model_registry`| Admin only | Admin / Service Role | Admin / Service Role | Admin only |
| `audit_log` | Admin only | Admin / Service Role | None (Immutable) | None |

---

## 6. Stored Functions and Triggers Reference

1. **`compute_products_search_tsv()`** (`BEFORE INSERT OR UPDATE ON products`)  
   Extracts text values across all language keys in `title`, `description`, `craft_story`, and `tags`, normalizes through `unaccent()`, and compiles into `products.search_tsv` with PostgreSQL `'simple'` configuration.

2. **`handle_new_user()`** (`AFTER INSERT ON auth.users`)  
   Automatically provisions corresponding row in `public.profiles`. Intelligently checks metadata and seeds child `artisan_profiles` or `buyer_profiles` based on requested role.

3. **`handle_order_status_change()`** (`AFTER INSERT OR UPDATE OF status ON orders`)  
   Audits order transition into `order_events` and dispatches notification records to both buyer and artisan inboxes.

4. **`claim_next_job(types text[], worker text)`** (`SECURITY DEFINER`)  
   Atomically selects the highest priority queued job using `FOR UPDATE SKIP LOCKED`, increments attempt counter, transitions status to `'running'`, and records `locked_at` and `locked_by`. Zero race-condition guarantee.

5. **`match_products(query_embedding vector(512), match_count int, filter jsonb)`**  
   Performs cosine distance vector search (`1 - (embedding <=> query_embedding)`) with dynamic filters for category, price range, and status.

6. **`search_products(q text, filters jsonb, lim int, off int)`**  
   Unified hybrid discovery combining:
   - Full-text search rank (`ts_rank_cd(search_tsv, tsquery)`)
   - Trigram title similarity (`similarity(title, q)`)
   - CLIP vector cosine reranking when `query_embedding` is provided.

---

## 7. Materialized Analytics Views

| View Name | Granularity | Key Aggregations | Unique Index for Concurrent Refresh |
|---|---|---|---|
| `mv_artisan_daily_sales` | Artisan, Day | `total_orders`, `total_units_sold`, `gross_revenue_inr`, `avg_order_value_inr` | `(artisan_id, sale_date)` |
| `mv_category_demand_weekly` | Category, Week | `rfq_count`, `order_count`, `total_units_demanded`, `total_gmv_inr` | `(category_id, week_start)` |
| `mv_search_terms` | Search Query | `search_count`, `unique_users`, `last_searched_at` | `(search_term)` |
| `mv_price_vs_market` | Category | `avg_product_price`, `min_price`, `max_price`, `avg_benchmark_price`, `price_variance_pct` | `(category_id)` |
| `mv_buyer_funnel` | Day, Buyer Type | `active_rfq_buyers`, `rfqs_created`, `quotes_received`, `orders_placed`, `orders_delivered` | `(stage_date, buyer_type)` |
| `mv_catalog_quality` | Category | `pct_with_embeddings`, `pct_with_enhanced_images`, `pct_with_voice_notes`, `avg_ai_confidence`, `export_ready_count` | `(category_id)` |
| `mv_ai_quality` | Model, Job Type | `total_jobs`, `success_rate_pct`, `avg_latency_ms`, `avg_confidence`, `avg_attempts` | `(model_name, job_type)` |

---

## 8. Supabase Storage Buckets Matrix

| Bucket ID | Access | Size Limit | Allowed MIME Types | Security Enforcement |
|---|---|---|---|---|
| `product-originals`| Private | 15 MB | `image/jpeg`, `image/png`, `image/webp`, `image/heic` | Owner (`auth.uid()`) or Admin only |
| `product-enhanced` | Public | 10 MB | `image/jpeg`, `image/png`, `image/webp` | Public read; owner upload |
| `product-thumbs` | Public | 2 MB | `image/jpeg`, `image/png`, `image/webp` | Public read; owner upload |
| `voice-notes` | Private | 25 MB | `audio/mpeg`, `audio/wav`, `audio/m4a`, `audio/ogg`, `audio/webm` | Owner or Admin only |
| `avatars` | Public | 5 MB | `image/jpeg`, `image/png`, `image/webp` | Public read; user scoped insert |
| `chat-media` | Private | 20 MB | `image/*`, `audio/*`, `application/pdf` | Conversation participants only |

---

## 9. Scheduled Maintenance Jobs (`pg_cron`)

| Schedule | Job Identifier | Command / Operation | Description |
|---|---|---|---|
| `0 */6 * * *` | `refresh_artifex_analytics_job` | `SELECT public.refresh_artifex_analytics();` | Refreshes all 7 materialized views concurrently |
| `5 0 * * *` | `expire_old_rfqs_job` | `UPDATE rfqs SET status='expired' WHERE needed_by < CURRENT_DATE` | Automatically closes past-deadline RFQs |
| `*/5 * * * *` | `release_stale_job_locks_job` | `UPDATE ai_jobs SET status='queued' WHERE status='running' AND locked_at < NOW() - 10 min` | Releases orphan worker locks; reschedules or fails |
| `0 3 * * 0` | `purge_old_events_job` | `DELETE FROM events WHERE created_at < NOW() - 13 months` | Complies with data minimization standards |
