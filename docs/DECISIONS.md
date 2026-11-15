# Artifex: Architectural Decision Records (ADRs)

## ADR-001: In-Process PostgreSQL Job Worker instead of Redis/Celery
- **Context**: The project strictly forbids Docker containers, Redis, and external queue brokers. All services must run locally on Windows/Linux/macOS with minimal operational overhead.
- **Decision**: We utilize PostgreSQL `FOR UPDATE SKIP LOCKED` on the `ai_jobs` table. The ML service runs an async in-process polling worker that acquires locks atomically, processes jobs, and writes status back.
- **Consequences**: Zero external daemon dependencies; fully transactional job enqueuing alongside product draft creation; guaranteed exactly-once processing per worker.

## ADR-002: Algorithmic Image Fidelity Guardrails
- **Context**: Generative AI tools (e.g. general Stable Diffusion or heavy inpainting) often hallucinate patterns, alter authentic natural dye shades (e.g. indigo, madder, turmeric), or smooth out authentic handloom textures. Buyers who receive products differing from photos will raise disputes, destroying artisan trust.
- **Decision**: Image enhancement is restricted to Zero-DCE (curve adjustment), CLAHE (contrast enhancement), and clean background normalization. Every enhanced image is evaluated against the raw photo using Color Histogram Chi-Square distance, SSIM, and Sobel edge variance. If fidelity thresholds fail (`delta_e > 12.0` or `ssim < 0.82`), the enhanced photo is automatically discarded and the raw image is retained.
- **Consequences**: 100% preservation of authentic craft colors and textures.

## ADR-003: Explainable Pricing with XGBoost & SHAP
- **Context**: Marginalized artisans often underprice their work due to lack of market data or pressure from middlemen. A black-box price recommendation is confusing and untrusted.
- **Decision**: Pricing combines a transparent bottom-up formula (material cost + artisan hours × regional living wage) with an XGBoost market model. SHAP (SHapley Additive exPlanations) values decompose the price into plain-language human factors shown on the mobile app.
- **Consequences**: Artisans clearly see why a price is suggested and can fine-tune hours or margins via an interactive slider.

## ADR-004: Multi-Provider LLM & ASR Abstraction with Offline Fallback
- **Context**: Cloud AI API keys may be absent, expired, or unavailable due to rural network drops.
- **Decision**: The ML service defines an abstract interface for LLM storytelling and ASR. It dynamically selects:
  1. Cloud API (if configured in `.env`),
  2. Local Ollama (if running on `localhost:11434`),
  3. Deterministic heuristic engine (generates structured titles, descriptions, and care instructions based on craft category metadata).
- **Consequences**: The application never crashes or halts due to missing external AI credentials.

## ADR-005: Text-Free First Mobile Interaction & Voice Notes
- **Context**: Many rural Indian artisans have low textual literacy and operate sub-$100 Android smartphones with cracked screens.
- **Decision**: All critical user actions rely on large icons (≥48dp), clear color coding (green/amber/red), audio prompts via Text-To-Speech (TTS) in 11 Indian languages, and voice note recordings instead of typing forms.
- **Consequences**: Artisans can successfully catalog products and negotiate B2B orders entirely through speech and touch.
