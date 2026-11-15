# Artifex Product Analytics & Telemetry Plan

## 1. Overview & Architectural Principles
The Artifex telemetry architecture is designed around four foundational constraints:
1. **Single Source of Truth**: All raw telemetry is stored in the primary Supabase PostgreSQL database under `public.events`. No secondary analytics database is required.
2. **Graceful Silent Degradation**: Third-party tooling (e.g. PostHog, Sentry) is wrapped in resilient adapters that silently fall back to local database persistence and in-memory logging whenever API keys are absent.
3. **Strict Privacy by Design (DPDP 2023)**: No Personally Identifiable Information (PII) such as phone numbers, personal names, email addresses, or exact GPS coordinates may ever be passed in event payloads.
4. **Offline First**: Mobile events queue in the persistent local outbox and sync opportunistically upon network restoration.

---

## 2. Event Taxonomy (21 Standardized Events)

| # | Event Name | Trigger Location | Description | Key Properties (Strictly Non-PII) |
|---|------------|------------------|-------------|-----------------------------------|
| 1 | `app_opened` | Mobile / Web | App session initialized | `session_id`, `platform`, `app_version`, `is_first_open` |
| 2 | `language_selected` | Mobile / Web | User selects or changes UI language | `language_code` (`hi`, `ta`, `en`, etc.), `previous_language` |
| 3 | `onboarding_step_completed` | Mobile / Web | Progression through registration / setup | `step_name`, `step_index`, `duration_seconds`, `role` |
| 4 | `photo_captured` | Mobile Camera | Artisan takes a photo of a craft product | `resolution`, `aspect_ratio`, `has_guide_framing`, `is_primary` |
| 5 | `image_enhanced` | API / Worker | AI Image Studio completes enhancement | `job_id`, `latency_ms`, `psnr`, `ssim`, `delta_e`, `guardrail_passed` |
| 6 | `enhancement_reverted` | Mobile | Artisan reverts back to original raw photo | `product_id`, `reason` (`color_mismatch`, `blur`, `preferred_original`) |
| 7 | `voice_recorded` | Mobile Audio | Artisan records craft narrative audio | `duration_seconds`, `language_detected`, `rms_db`, `noise_floor_db` |
| 8 | `transcript_edited` | Mobile | Artisan edits voice transcription text | `original_len`, `edited_len`, `edit_distance_levenshtein`, `edit_ratio` |
| 9 | `draft_field_accepted` | Mobile Form | Artisan approves AI-extracted attribute | `field_name` (`material`, `technique`, `colors`, `dimensions`) |
| 10| `draft_field_edited` | Mobile Form | Artisan overrides AI-extracted attribute | `field_name`, `ai_val_len`, `user_val_len` |
| 11| `draft_field_rejected` | Mobile Form | Artisan clears AI-extracted attribute | `field_name` |
| 12| `price_suggested` | API Pricing | Pricing engine outputs suggested price | `product_id`, `suggested_price`, `cost_plus_price`, `market_model_price` |
| 13| `price_accepted` | Mobile Form | Artisan accepts AI price recommendation | `suggested_price`, `final_price`, `variance_pct` |
| 14| `price_overridden` | Mobile Form | Artisan manually inputs custom price | `suggested_price`, `final_price`, `delta_inr`, `delta_pct` |
| 15| `product_published` | Mobile / API | Listing passes checks and goes live | `product_id`, `category_slug`, `price_inr`, `moq`, `images_count`, `has_voice_story` |
| 16| `search_performed` | Mobile / API | Buyer searches marketplace catalog | `query_length`, `category_filter`, `results_count`, `has_zero_results` |
| 17| `visual_search_used` | Mobile / API | Buyer searches by image CLIP embedding | `top_sim_score`, `category_matched`, `results_count` |
| 18| `product_viewed` | Mobile / Web | Product detail page loaded | `product_id`, `category_slug`, `artisan_id`, `price_inr`, `view_source` |
| 19| `favourite_added` | Mobile / Web | Buyer adds product to shortlist | `product_id`, `category_slug` |
| 20| `rfq_created` | Mobile / API | Buyer initiates Request for Quote | `rfq_id`, `category_id`, `quantity`, `target_price`, `lead_days` |
| 21| `quote_submitted` | Mobile / API | Artisan quotes on an open RFQ | `rfq_id`, `quote_id`, `unit_price`, `lead_time_days`, `is_below_market` |
| 22| `message_sent` | Mobile / Realtime| Chat message or voice note dispatched | `conversation_id`, `has_audio`, `has_attachment`, `auto_translated` |
| 23| `order_status_changed` | API / Worker | State machine advances order status | `order_id`, `from_status`, `to_status`, `total_amount`, `carrier` |
| 24| `review_posted` | Mobile / API | Buyer rates and reviews completed order| `order_id`, `artisan_id`, `rating` (1..5), `has_comment` |

---

## 3. User Properties & Anonymization
All client and server tracking wrappers automatically attach the following non-PII user traits:
- `role`: `'artisan' | 'buyer' | 'admin'`
- `preferred_language`: ISO code (`hi`, `ta`, `en`, `mr`, `gu`, etc.)
- `state`: Indian state name (e.g. `'Rajasthan'`, `'Tamil Nadu'`)
- `craft_type`: Primary handicraft specialization (e.g. `'Blue Pottery'`, `'Channapatna Toys'`)
- `buyer_type`: Organization classification (`'retailer' | 'exporter' | 'wholesaler' | 'individual'`)
- `ip_address`: Automatically masked to subnet CIDR `/24` (e.g. `103.21.244.0`) or hashed with salt before storage.

---

## 4. Key Growth Funnels

### A. Artisan Activation Funnel
1. `app_opened` (New user)
2. `onboarding_step_completed` (`step_name='role_select'`, `role='artisan'`)
3. `photo_captured` (First draft photo)
4. `product_published` (First active catalog listing)
*Target Activation SLA*: $\le 7$ minutes from app open to first published listing.

### B. Listing Creation Velocity Funnel
1. `photo_captured` ($t_0$)
2. `image_enhanced`
3. `voice_recorded`
4. `price_suggested`
5. `product_published` ($t_1$)
*Target Metric*: Median duration $(t_1 - t_0) \le 180\text{ seconds}$.

### C. B2B Buyer Sourcing Funnel
1. `product_viewed` / `search_performed`
2. `rfq_created`
3. `quote_submitted`
4. `order_status_changed` (`to_status='confirmed'`)
5. `order_status_changed` (`to_status='delivered'`)
6. `review_posted`
*Target Metric*: RFQ-to-Confirmed Order Conversion Rate $\ge 25\%$.

---

## 5. Retention & Cohorts
- **D1 Retention**: User returns within 24–48 hours of initial signup event.
- **D7 Retention**: User returns between days 6 and 8.
- **D30 Retention**: User active between days 28 and 32.
- **Repeat Buyer Rate**: Proportion of buyers with $\ge 2$ confirmed orders within a 90-day window.

---

## 6. A/B Testing & Feature Flags Hook
Experiments are configured via Supabase `public.feature_flags` and evaluated client/server-side:
- `voice_first_onboarding`:
  - Variant A (Control): Standard visual icon form.
  - Variant B (Treatment): Audio-prompted voice recorder opens immediately on Step 1.
- `transparent_price_display`:
  - Variant A: Final suggested price only.
  - Variant B: Interactive cost breakdown showing Materials, Labour, Packaging, and Margin percentages.
- `instant_rfq_matching`:
  - Variant A: Broadcast to all artisans in state.
  - Variant B: Vector embedding semantic match to top 5 catalog artisans.
