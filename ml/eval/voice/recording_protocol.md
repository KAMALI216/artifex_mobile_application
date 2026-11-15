# Artifex Indic Voice Recording Protocol

## 1. Overview & Objective
This protocol establishes the standardized procedure for capturing authentic artisan voice notes across Indian craft clusters. The goal is to evaluate ASR performance (WER/CER) and field extraction accuracy (F1) in real-world craft workshop conditions.

---

## 2. Target Demographic & Language Coverage
- **Artisan Clusters**:
  - Gorakhpur Terracotta (Uttar Pradesh - Hindi / Bhojpuri)
  - Kanchipuram Silk Weaving (Tamil Nadu - Tamil)
  - Channapatna Lacquerware (Karnataka - Kannada)
  - Dhokra Bell Metal (Chhattisgarh - Chhattisgarhi / Hindi)
  - Madhubani Folk Art (Bihar - Maithili / Hindi)
  - Paithani & Warli (Maharashtra - Marathi)
- **Primary Languages Evaluated**: Hindi (`hi`), Tamil (`ta`), Kannada (`kn`), Telugu (`te`), Bengali (`bn`), Marathi (`mr`), Gujarati (`gu`), Odia (`or`), Punjabi (`pa`), and Indian English (`en`).

---

## 3. Acoustic & Field Environment Protocol
Craft workshops present unique acoustic challenges that models must tolerate:
1. **Loom Rhythm**: Background rhythmic shuttles and pedal clicking (~55-65 dB SPL).
2. **Potter's Wheel & Chisel**: Low-frequency rotational hum and sharp metal tapping.
3. **Open Courtyard Echo**: Semi-reverberant outdoor clay huts.
4. **Distance & Angle**:
   - Smartphone held at 5-10 cm distance from artisan's lips.
   - 45-degree off-axis orientation to eliminate explosive breath plosives (`p`, `b`, `bh`).
5. **Format Standard**:
   - 16,000 Hz sample rate (16 kHz), single channel (mono), 16-bit linear PCM WAV or Opus webm.
   - Maximum duration: 180 seconds (3 minutes).

---

## 4. Spoken Guided Narrative Prompts
Artisans are guided through five icon-prompted visual stages:
1. **🏷️ Name (शिल्प का नाम / பெயர்)**: Identity of the craft item and cluster origin.
2. **🧵 Material (सामग्री / பொருட்கள்)**: Pure raw components (e.g., Tussar silk, black river silt, bell metal).
3. **📐 Size & Weight (आकार व वज़न / அளவு)**: Dimensions in inches/cm and approximate weight in grams/kg.
4. **🏺 Use (उपयोग / பயன்பாடு)**: Sacred ritual, daily functional use, home decor, or festive attire.
5. **📖 Heritage Story (परंपरा और कहानी / கதை)**: Generational lineage, motif symbolism, and crafting hours.

---

## 5. Informed Consent & Privacy
1. Artisans must be given oral consent briefing in their mother tongue.
2. PII warning: Artisans are advised not to speak phone numbers, bank accounts, or Aadhaar numbers.
3. Automated PII scrubbing: All captured audio is processed through the Artifex PII scrubber before cloud or third-party inference.
4. GI Claims: Claims of "GI-tagged" or "GI certified" must have verification documents attached; otherwise they are designated as unverified traditional handcrafts.
