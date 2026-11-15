# Artifex Privacy & Data Governance Architecture

## 1. Compliance Standard: Digital Personal Data Protection Act (DPDP) 2023
Artifex is built from the ground up to respect Indian data sovereignty and privacy rights under the **Digital Personal Data Protection Act (DPDP), 2023**.

The platform processes personal data with purpose limitation, explicit consent, strict data minimization, and automated user control.

---

## 2. In-App Analytics Opt-Out
Users retain unconditional control over behavioral telemetry tracking:
- **Toggle Location**: Settings $\rightarrow$ Privacy $\rightarrow$ "Share Usage & Crash Analytics".
- **Default State**: Enabled on first launch with an explicit onboarding disclosure.
- **Client Storage**: Persisted locally in `expo-secure-store` (`artifex_analytics_opt_out`).
- **Enforcement**:
  - When opted out, the client `track()` function immediately discards all outbound event dispatches.
  - The backend `track()` wrapper inspects the user's profile metadata `analytics_opt_out` and aborts writing to the `events` table.
  - Opting out does **not** degrade core platform capabilities: artisans can still publish products, receive RFQs, and fulfill orders.

---

## 3. IP Anonymisation & Geolocation Privacy
- To safeguard artisans and buyers against device fingerprinting and location tracking:
  - **IPv4 Addresses**: The final octet is masked to zero (e.g., `103.21.244.178` $\rightarrow$ `103.21.244.0`) prior to ingestion into the database or dispatch to third-party endpoints.
  - **IPv6 Addresses**: The last 80 bits are zeroed out.
  - **Geographic Granularity**: Only state and district level identifiers are retained for regional craft matching. Exact GPS coordinates are never collected or stored in telemetry.

---

## 4. 13-Month Event Retention & Nightly Automated Purge
- Raw user interaction records in `public.events` have an active legal lifespan of **13 months (395 days)** from `created_at`.
- An automated, idempotent nightly pipeline script (`scripts/nightly_pipeline.py`) executes:
  ```sql
  DELETE FROM public.events
  WHERE created_at < NOW() - INTERVAL '13 months';
  ```
- Materialized aggregate metrics (such as weekly category volume and monthly GMV) persist indefinitely as anonymized statistical rollups without individual user IDs.

---

## 5. Non-PII Event Payload Guarantee
All tracking wrappers enforce an automated sanitization pass that scrubs known PII fields from `props`:
- Scrubbed patterns:
  - Phone numbers (`+91...`, 10-digit mobile)
  - Email addresses (`*@*.*`)
  - Personal individual names
  - Bank account numbers, IFSC codes, UPI IDs
  - Aadhaar / PAN / Government identification numbers
- Allowed event properties:
  - Anonymous UUIDs (`user_id`, `session_id`, `product_id`, `rfq_id`)
  - Enums (`craft_category`, `buyer_type`, `carrier_name`, `language_code`)
  - Numeric metrics (`duration_seconds`, `price_inr`, `quantity`, `edit_distance`)

---

## 6. User Rights Fulfillment: Export & Purge

### A. Right to Access (Data Export)
- Endpoint: `POST /admin/users/{user_id}/export`
- Generates an encrypted archive containing:
  - Profile metadata (`profiles`, `artisan_profiles` or `buyer_profiles`)
  - Product catalog records & pricing cost sheets
  - Historical orders & order event logs
  - Stored audio transcripts and conversation history

### B. Right to Erasure (Data Purge)
- Endpoint: `POST /admin/users/{user_id}/purge`
- Permanently erases:
  1. User database rows from all 27 tables (cascading foreign keys).
  2. Supabase Storage bucket objects (`products/<user_id>/*`, `voice/<user_id>/*`).
  3. Supabase Auth user record.
- Leaves an immutable entry in `public.audit_log` documenting the purge execution timestamp without recording personal identifiers.
