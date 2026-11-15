# Artifex: Test Plan & Validation Gates

## 1. Overview & Principles

Artifex enforces a strict **Local Validation Gate** standard. Because external CI services, Docker containers, and git hooks are forbidden, all quality gates are executed locally on developer workstations (Windows/macOS/Linux) via unified automation scripts (`scripts/check.ps1` and `scripts/check.sh`).

A phase or pull-request is only deemed ready if **all** validation suites pass with zero warnings in strict mode.

---

## 2. Test Suites

### 2.1 Backend API Test Suite (`services/api`)
- **Framework**: `pytest`, `pytest-asyncio`, `httpx`.
- **Coverage Areas**:
  1. **Configuration & Settings**: Test fail-fast validation when mandatory variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are missing. Test silent graceful degradation for optional keys (`SENTRY_DSN`, `POSTHOG_KEY`).
  2. **Security & Rate Limiting**: In-process rate limiter blocks excessive requests; CORS headers and security headers are enforced.
  3. **Auth & Role Authorization**: Test JWT verification, unauthorized 401 responses, and role enforcement (artisan vs buyer privileges).
  4. **Catalog Lifecycle**:
     - Product creation initiates draft status `draft_processing` and inserts job into `ai_jobs`.
     - Fetch product returns original media, enhanced media, and explainable pricing.
     - Artisan `approve` endpoint transitions status to `published` and records final price.
     - Artisan `reject` endpoint allows reverting enhanced media or regenerating drafts.
  5. **RFQ & Orders**:
     - Buyer can create RFQ; Artisan can submit bid; Buyer can accept bid.
     - Order creation calculates line items and escrow status correctly.

### 2.2 ML Pipeline & Fidelity Guardrail Test Suite (`services/ml`)
- **Framework**: `pytest`, `numpy`, `scipy`, `scikit-image`, `opencv-python`.
- **Coverage Areas**:
  1. **Fidelity Guardrail Verification**:
     - Test color preservation: Ensure color histogram Chi-Square test triggers rejection when hue/saturation drift exceeds threshold (`delta_e > 12.0`).
     - Test texture and geometry: Structural Similarity Index (SSIM) must reject blurring or generative hallucination below `0.82`.
     - Test auto-reversion: On fidelity failure, the pipeline must preserve the raw artisan photo and mark `fidelity_passed = False`.
  2. **Explainable Pricing Engine**:
     - Verify XGBoost prediction against baseline fair wage: `price >= material_cost + (hours * base_hourly_wage)`.
     - Verify SHAP contribution decomposition matches the total recommended price.
     - Test wholesale tier generation (e.g. 10+ units = 12% discount, 50+ units = 20% discount).
  3. **Speech & Translation Fallback**:
     - Test transcription output structure with confidence scoring.
     - Verify Indic translation fallback handles all 11 supported languages gracefully.
  4. **LLM Provider Abstraction**:
     - Test cloud API mode, local Ollama mode, and offline deterministic fallback mode.
     - Verify generated output strictly conforms to the expected Pydantic schema (title, cultural story, materials list).

### 2.3 Mobile App Test Suite (`apps/mobile`)
- **Framework**: `jest`, `@testing-library/react-native`, `typescript`.
- **Coverage Areas**:
  1. **Accessibility & Text-Free Design**:
     - Ensure touch targets for primary actions (Camera, Record, Approve, Reject) are ≥48dp.
     - Test TTS (Text-To-Speech) audio prompt triggers on screen transitions.
  2. **Offline Draft Queue**:
     - Test SQLite draft insertion when offline.
     - Test queue replay and sync when network transitions to online.
  3. **AI Draft Review Component**:
     - Test before/after image comparison toggle.
     - Test price slider adjustment and margin recalculation.
  4. **Internationalization**:
     - Test that all UI strings exist across all 11 supported language dictionaries without missing key fallbacks.

---

## 3. Local Validation Gate Checklist
Executed via `scripts/check.ps1`:
1. `mypy` and `ruff` on `services/api`
2. `mypy` and `ruff` on `services/ml`
3. `pytest` test suite on `services/api`
4. `pytest` test suite on `services/ml`
5. `tsc --noEmit` and `jest` on `apps/mobile`
6. SQL migration validation on `supabase/migrations`
