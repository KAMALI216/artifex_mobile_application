"""
Intelligent Voice-to-Text Formatting Engine for Artifex.
Automatically converts raw speech transcripts into properly formatted text:
- Adds sentence capitalization, commas, and sentence-terminating punctuation (full stops / danda).
- Supports English, Tamil, Hindi, and other Indic regional languages.
- Preserves craft terminology, numbers, dimensions, and authentic artisan vocabulary.
"""

import re
from typing import List, Set

CRAFT_PROPER_NOUNS: Set[str] = {
    "Dhokra", "Terracotta", "Kalamkari", "Channapatna", "Madhubani", "Pattachitra",
    "Banarasi", "Chanderi", "Tussar", "Ikat", "Chikankari", "Bidri", "Warli",
    "Ajrakh", "Phulkari", "Paithani", "Korvai", "Kansa", "Blue Pottery", "Lacquer",
    "Bell Metal", "Meenakari", "Papier-Mache", "Mulberry Silk", "Sheesham",
    "Hale Mara", "Sandstone", "Makrana", "Zari", "Kantha", "Batik", "Kanchipuram",
    "Pochampally", "Kullu", "Kathputli", "Tanjore", "Mysore", "Kashmiri"
}

# English conjunctions and transitions that typically warrant comma insertion when connecting clauses
EN_CLAUSE_CONJUNCTIONS = ["and", "but", "so", "because", "although", "whereas", "while"]

# Hindi sentence-ending markers
HI_SENTENCE_ENDERS = [
    r"\bहै\b", r"\bहूँ\b", r"\bहैं\b", r"\bथा\b", r"\bथी\b", r"\bथे\b",
    r"\bगया\b", r"\bगई\b", r"\bगए\b", r"\bबनाया\b", r"\bबनाई\b", r"\bबनाए\b",
    r"\bसकते हैं\b", r"\bसकती है\b", r"\bदीजिए\b", r"\bकीजिए\b", r"\bहोता है\b",
    r"\bहोती है\b", r"\bरखा है\b", r"\bकिया है\b"
]

# Tamil sentence-ending markers
TA_SENTENCE_ENDERS = [
    r"\bசெய்யப்பட்டுள்ளது\b", r"\bஉள்ளது\b", r"\bஉள்ளன\b", r"\bஆகும்\b",
    r"\bஉருவானது\b", r"\bபயன்படுத்தப்பட்டுள்ளது\b", r"\bநெய்யப்பட்டது\b",
    r"\bசெதுக்கப்பட்டுள்ளது\b", r"\bதயாரிக்கப்பட்டது\b", r"\bபொருந்தும்\b",
    r"\bஅமைந்துள்ளது\b", r"\bவடிவமைக்கப்பட்டது\b"
]


def format_speech_transcript(raw_text: str, language: str = "en") -> str:
    """
    Formats a raw ASR transcript with proper capitalization, commas, and sentence-ending punctuation.
    Preserves numbers, measurements, and craft vocabulary.
    """
    if not raw_text or not raw_text.strip():
        return ""

    text = raw_text.strip()
    # Normalize multiple whitespace
    text = re.sub(r"\s+", " ", text)

    lang = (language or "en").strip().lower()
    if lang.startswith("ta"):
        return _format_tamil_transcript(text)
    elif lang.startswith("hi"):
        return _format_hindi_transcript(text)
    elif lang in ("te", "kn", "ml", "mr", "bn", "gu", "pa", "or"):
        return _format_indic_transcript(text, lang)
    else:
        return _format_english_transcript(text)


def _format_english_transcript(text: str) -> str:
    # 1. Capitalize proper craft terms
    for term in CRAFT_PROPER_NOUNS:
        pattern = re.compile(rf"\b{re.escape(term)}\b", re.IGNORECASE)
        text = pattern.sub(term, text)

    # 2. Add comma before conjunctions if preceded by >= 4 words without comma or period
    tokens = text.split(" ")
    formatted_tokens: List[str] = []
    words_since_punct = 0

    for token in tokens:
        clean_token = token.lower().strip(".,;:?!")
        if clean_token in EN_CLAUSE_CONJUNCTIONS and words_since_punct >= 4:
            if formatted_tokens and not formatted_tokens[-1].endswith((",", ".", "!", "?", ";", ":")):
                formatted_tokens[-1] = formatted_tokens[-1] + ","
            words_since_punct = 0

        formatted_tokens.append(token)
        if token.endswith((",", ";")):
            words_since_punct = 0
        elif token.endswith((".", "!", "?")):
            words_since_punct = 0
        else:
            words_since_punct += 1

    text = " ".join(formatted_tokens)

    # 3. Add periods for long run-on thoughts (every 14-22 words without terminal punct)
    segments = re.split(r"([.!?])", text)
    rebuilt_segments: List[str] = []
    for seg in segments:
        if seg in (".", "!", "?"):
            rebuilt_segments.append(seg)
            continue
        words = seg.strip().split(" ")
        if len(words) > 16:
            # Look for a comma or conjunction near the middle to break into sentences
            midpoint = len(words) // 2
            split_idx = -1
            for i in range(midpoint - 3, min(len(words), midpoint + 4)):
                w = words[i].lower().strip(".,")
                if w in ("and", "which", "it", "also", "with", "then", "this"):
                    split_idx = i
                    break
            if split_idx > 0:
                left = " ".join(words[:split_idx]).rstrip(",") + "."
                right = " ".join(words[split_idx:])
                rebuilt_segments.append(f"{left} {right}")
                continue
        rebuilt_segments.append(seg)

    text = "".join(rebuilt_segments)
    text = re.sub(r"\s+", " ", text).strip()

    # 4. Capitalize first letter of every sentence
    def cap_match(match):
        punct = match.group(1)
        space = match.group(2)
        char = match.group(3).upper()
        return f"{punct}{space}{char}"

    # First character
    if text and text[0].islower():
        text = text[0].upper() + text[1:]

    # After .!?
    text = re.sub(r"([.!?])(\s+)([a-z])", cap_match, text)

    # 5. Ensure final full stop
    if text and not text.endswith((".", "!", "?", "।")):
        text = text + "."

    return text


def _format_hindi_transcript(text: str) -> str:
    # Insert danda (।) after common sentence enders if not already punctuated
    for ender in HI_SENTENCE_ENDERS:
        text = re.sub(rf"({ender})(?!\s*[,।.\?!])", r"\1।", text)

    # Add commas after list transition markers (जैसे, और, तथा)
    text = re.sub(r"\b(जैसे|उदाहरण के लिए)\b(?!\s*[,])", r"\1,", text)

    # Clean double dandas or commas
    text = re.sub(r"[।.]+", "।", text)
    text = re.sub(r",+", ",", text)
    text = re.sub(r"\s+([।,])", r"\1", text)
    text = re.sub(r"([।,])([^\s])", r"\1 \2", text)

    text = text.strip()
    if text and not text.endswith(("।", ".", "!", "?")):
        text = text + "।"
    return text


def _format_tamil_transcript(text: str) -> str:
    # Insert full stop after common Tamil sentence enders if not already punctuated
    for ender in TA_SENTENCE_ENDERS:
        text = re.sub(rf"({ender})(?!\s*[,.\?!])", r"\1.", text)

    # Clean double periods or commas
    text = re.sub(r"\.+", ".", text)
    text = re.sub(r",+", ",", text)
    text = re.sub(r"\s+([.,])", r"\1", text)
    text = re.sub(r"([.,])([^\s])", r"\1 \2", text)

    text = text.strip()
    if text and not text.endswith((".", "!", "?")):
        text = text + "."
    return text


def _format_indic_transcript(text: str, lang: str) -> str:
    # Generic Indic cleanup: ensure sentence termination and normalized punctuation
    text = re.sub(r"\s+", " ", text).strip()
    if text and not text.endswith((".", "।", "!", "?")):
        terminator = "।" if lang in ("hi", "bn", "mr") else "."
        text = text + terminator
    return text
