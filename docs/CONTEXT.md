# Artifex: Product Context & Requirements

## 1. Executive Summary
**Artifex** is a production-grade, offline-first mobile application and intelligent backend ecosystem engineered specifically for marginalized Indian artisans. It bridges traditional Indian craftsmanship (such as Madhubani art, Channapatna lacquerware, Kanchipuram weaving, Dhokra bell metal casting, and Jaipur Blue Pottery) with domestic and international B2B buyers (retailers, wholesalers, boutique curators, exporters, and conscious individual collectors).

Marginalized artisans frequently face severe barriers to digital trade:
- **Low literacy & language exclusion**: Inability to read or type complex English/Hindi ecomm\
rce forms.
- **Hardware & network constraints**: Low-cost Android smartphones (2GB-3GB RAM), cracked screens, intermittent 2G/3G/4G connectivity, high battery drain.
- **Exploitative middlemen & opaque pricing**: Distress selling without knowledge of material costs, fair hourly wage calculation, or global market demand.
- **Digital catalogue friction**: Inability to capture studio-quality photographs or craft compelling marketing descriptions.

Artifex solves these foundational bottlenecks by implementing:
1. **"Text-Free First" UI & Voice-Driven Interaction**: Large touch targets (≥48dp), intuitive visual icons, audio prompts (TTS), and voice-note input in their native dialect.
2. **Transparent, Explainable AI Pipelines**: Automated, fidelity-preserving photo enhancement, automatic speech recognition (ASR) in Indic languages, neural translation, automated storytelling generation, and an explainable pricing engine powered by machine learning and SHAP.
3. **Strict Fidelity Guardrails**: Ensuring enhanced photos never distort the authentic handmade texture, dye colors, or geometry of the artisan's piece, preventing buyer disputes.
4. **Offline-Resilient Architecture**: Full draft creation, audio recording, and pricing estimates stored locally in SQLite, syncing automatically when connectivity is restored.
5. **Direct B2B Buyer Matching**: Connecting artisans directly with bulk buyers, verified fair-trade exporters, and retailers via structured Requests For Quotation (RFQ) and transparent escrow milestones.

---

## 2. Target Personas

### 2.1 Primary Persona: The Rural Artisan
- **Name**: Lakshmi Devi
- **Age**: 42
- **Location**: Madhubani District, Bihar
- **Craft**: Traditional Mithila / Madhubani hand-painted tussar silk stoles and folk art paper scrolls.
- **Literacy**: Limited formal education; speaks Maithili and conversational Hindi; cannot read or write fluently.
- **Device**: Sub-$100 Android smartphone (Android 11, 2GB RAM, cracked screen, 3G data connection).
- **Core Needs**:
  - Ability to tap a large microphone icon and speak naturally about the materials, natural pigments (indigo, turmeric, soot), time taken, and story behind the motif.
  - Clear, spoken audio instructions in Hindi or Maithili explaining what step to take next.
  - Fair price recommendation that guarantees minimum living wages for her hours of intricate handwork.
  - Direct connection to buyers who value authentic GI-tagged crafts.

### 2.2 Secondary Persona: The B2B Wholesale Buyer / Boutique Curator
- **Name**: Arjun Mehta
- **Age**: 35
- **Location**: Mumbai / Export House (shipping to EU & North America)
- **Role**: Sourcing Director for an ethical home decor and lifestyle brand.
- **Device**: Modern Android/iOS smartphone, high-speed fiber connection.
- **Core Needs**:
  - High-fidelity product imagery that accurately represents true dye shades and weaves.
  - Reliable artisan verification, craft origin details, and verifiable authenticity.
  - Structured RFQ workflow: sample orders, lead time estimation, bulk tiered pricing, and production capacity tracking.
  - Verified supply chain with ethical fair-trade compliance data.

---

## 3. Supported Languages
Artifex supports 11 Indian languages across both mobile UI and backend speech/translation pipelines:
1. **English** (`en`) - Secondary / Buyer interface
2. **Hindi** (`hi`) - Core artisan language (Devanagari)
3. **Tamil** (`ta`) - Southern weaving and bronze casting clusters
4. **Telugu** (`te`) - Kalamkari and Kondapalli toy clusters
5. **Kannada** (`kn`) - Channapatna toys and Ilkal saree clusters
6. **Malayalam** (`ml`) - Aranmula metal mirrors and bell metal
7. **Marathi** (`mr`) - Paithani sarees and Warli folk art
8. **Bengali** (`bn`) - Terracotta, Dokra, and Kantha embroidery
9. **Gujarati** (`gu`) - Ajrakh block printing, Rogan art, and Kutchi embroidery
10. **Odia** (`or`) - Pattachitra painting and Pipili applique work
11. **Punjabi** (`pa`) - Phulkari embroidery and woodcraft

---

## 4. Key Functional Modules

### 4.1 "Text-Free First" Voice Studio (Artisan Mobile App)
- **Camera Capture with Guided Framing**: High-contrast outline overlays showing optimal lighting, distance, and angle for craft items.
- **Voice Story Recording**: Big tap-to-talk microphone with real-time audio visualizer, capturing the artisan's narrative (materials, dyes, history, hours).
- **Audio Prompts (TTS)**: Spoken voice playback in the selected Indian language explaining actions, confirmations, and pricing breakdown.
- **Offline Draft Queue**: Full local persistence using SQLite; crafts can be photographed, voice-recorded, and drafted in remote villages without internet.

### 4.2 AI Enhancement & Fidelity Guardrail Engine
- **Photo Enhancement**: Zero-DCE (Zero-Reference Deep Curve Estimation) with CLAHE fallback for low-light rural workshops, plus rembg background normalization.
- **Fidelity Verification**: Strict algorithmic guardrail measuring Color Histogram Chi-Square distance, SSIM (Structural Similarity Index), and Edge Drift. If enhancement alters authentic dye shades or textures beyond tolerance threshold, the system auto-reverts to the original photo.
- **Speech-to-Text & Translation**: IndicConformer / faster-whisper speech recognition with AI4Bharat IndicTrans2 translation to English and regional buyer languages.
- **Transparent Draft Review**: Artisans see side-by-side Before/After comparisons, listen to audio transcription, and have 100% control to edit, approve, or reject any AI output.

### 4.3 Explainable Pricing & Fair Wage Engine
- **Fair Wage Calculator**: Based on region-specific rural artisan living wages, material expenditure, tool wear-and-tear, and hours invested.
- **XGBoost & SHAP Explainability**: Models market price based on craft category, dimensions, weight, complexity, and seasonality. Generates human-understandable breakdown factors (e.g., "+₹350 due to 14 hours of fine hand-detailing", "+₹180 natural indigo dye premium").
- **Tiered Wholesale Pricing**: Automatic discount curve calculation for bulk B2B purchases (1-5 units, 6-25 units, 26-100+ units).

### 4.4 B2B Buyer Marketplace & RFQ Engine
- **Visual & Semantic Search**: Vector embeddings (CLIP / pgvector) allowing buyers to search by photo, craft technique, or natural language query ("indigo dyed raw silk scarf with geometric motifs").
- **RFQ (Request For Quotation) System**: B2B buyers can submit bulk purchase inquiries with required delivery dates, custom colorways, and quantity specifications.
- **Artisan-Friendly Bidding**: Artisans receive voice-prompted alerts with clear visual cards showing order size, deadline, and payment terms.
