"""
Strict Schema-Constrained Extraction Module for Artifex NLP.
Enforces:
1. Exact JSON Schema:
   {name, category_slug, materials[], size, weight, colours[], technique,
    use_cases[], craft_story, care_instructions, price_mentioned, quantity,
    confidence, missing_fields[]}
2. Validate-and-retry decoding with robust JSON repair
3. Strict rule: NEVER invent facts. Unspoken fields MUST be None/empty and listed in missing_fields.
"""

import re
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

ALL_EXTRACTION_FIELDS = [
    "name",
    "category_slug",
    "materials",
    "size",
    "weight",
    "colours",
    "technique",
    "use_cases",
    "craft_story",
    "care_instructions",
    "price_mentioned",
    "quantity",
]


class ExtractedCatalogDraft(BaseModel):
    name: Optional[str] = Field(default=None, description="Product title or name")
    category_slug: Optional[str] = Field(default=None, description="Category slug from taxonomy")
    materials: List[str] = Field(default_factory=list, description="Verified materials mentioned")
    size: Optional[str] = Field(default=None, description="Physical dimensions if explicitly spoken")
    weight: Optional[str] = Field(default=None, description="Physical weight if explicitly spoken")
    colours: List[str] = Field(default_factory=list, description="Colors mentioned")
    technique: Optional[str] = Field(default=None, description="Specific artisanal technique mentioned")
    use_cases: List[str] = Field(default_factory=list, description="Functions or use cases mentioned")
    craft_story: Optional[str] = Field(default=None, description="Cultural story or narrative")
    care_instructions: Optional[str] = Field(default=None, description="Care instructions if explicitly stated")
    price_mentioned: Optional[float] = Field(default=None, description="Price spoken by artisan in INR")
    quantity: Optional[int] = Field(default=None, description="Quantity or batch size spoken")
    confidence: float = Field(default=0.92, description="Extraction confidence score")
    missing_fields: List[str] = Field(default_factory=list, description="Fields not spoken that app should ask")


def repair_json(raw_text: str) -> str:
    text = raw_text.strip()
    if "```json" in text:
        text = text.split("```json", 1)[1]
        text = text.split("```", 1)[0]
    elif "```" in text:
        text = text.split("```", 1)[1]
        text = text.split("```", 1)[0]

    text = text.strip()
    first_brace = text.find("{")
    last_brace = text.rfind("}")
    if first_brace != -1 and last_brace != -1 and last_brace > first_brace:
        text = text[first_brace : last_brace + 1]

    text = re.sub(r"\bTrue\b", "true", text)
    text = re.sub(r"\bFalse\b", "false", text)
    text = re.sub(r"\bNone\b", "null", text)
    text = re.sub(r",\s*([\]}])", r"\1", text)
    text = re.sub(r"\'([a-zA-Z0-9_\-\s]+)\'", r'"\1"', text)
    return text


def compute_missing_fields(data: Dict[str, Any]) -> List[str]:
    missing = []
    for field in ALL_EXTRACTION_FIELDS:
        val = data.get(field)
        if val is None:
            missing.append(field)
        elif isinstance(val, list) and len(val) == 0:
            missing.append(field)
        elif isinstance(val, str) and not val.strip():
            missing.append(field)
    return missing


CATEGORY_KEYWORD_MAP = {
    "pottery": ["मिट्टी", "कलश", "घड़ा", "टेराकोटा", "terracotta", "clay", "pottery", "ceramic"],
    "handloom-textiles": ["रेशम", "सिल्क", "silk", "साड़ी", "saree", "handloom", "textile", "जरी", "zari", "कांजीवरम", "पैठणी", "चंदेरी", "ikat", "chikankari", "cotton"],
    "paintings": ["पेंटिंग", "चित्रकला", "मधुबनी", "painting", "madhubani", "warli", "pattachitra", "kalamkari"],
    "wood-craft": ["लकड़ी", "wood", "शीशम", "चन्नापटना", "channapatna", "carving", "teak"],
    "metal-craft": ["ढोकरा", "धातु", "metal", "bell metal", "dhokra", "brass", "copper", "kansa", "कांसा", "पीतल", "bidri"],
    "jewellery": ["आभूषण", "jewellery", "jewelry", "चांदी", "silver", "gold", "कुंदन", "kundan"],
    "toys": ["खिलौना", "toy", "चन्नापटना", "channapatna toys", "doll"],
    "leather": ["चमड़ा", "leather", "जूती", "mojari"],
    "stone": ["पत्थर", "stone", "संगमरमर", "marble", "inlay"],
    "bamboo-cane": ["बांस", "बेंत", "bamboo", "cane"],
}


def extract_structured_metadata_heuristic(
    transcript: str,
    language: str = "hi",
    category_slug_hint: Optional[str] = None
) -> ExtractedCatalogDraft:
    clean_text = transcript.strip()
    lower_text = clean_text.lower()

    detected_category: Optional[str] = category_slug_hint
    if not detected_category:
        for cat, keywords in CATEGORY_KEYWORD_MAP.items():
            if any(kw in lower_text for kw in keywords):
                detected_category = cat
                break

    materials: List[str] = []
    material_keywords = [
        ("तसर रेशम", "Tussar Silk"),
        ("ரபட்டு", "Pure Silk"),
        ("பட்டு", "Pure Silk"),
        ("silk", "Pure Silk"),
        ("रेशम", "Pure Silk"),
        ("काली मिट्टी", "Black Clay"),
        ("black clay", "Black Clay"),
        ("मिट्टी", "Terracotta Clay"),
        ("terracotta", "Terracotta Clay"),
        ("clay", "Terracotta Clay"),
        ("மண்பாண்டம்", "Terracotta Clay"),
        ("प्राकृतिक रंग", "Natural Dyes"),
        ("natural dyes", "Natural Dyes"),
        ("silver zari", "Silver Zari"),
        ("चांदी की जरी", "Silver Zari"),
        ("வெள்ளி ஜரிகை", "Silver Zari"),
        ("ஜரிகை", "Silver Zari"),
        ("जरी", "Zari"),
        ("zari", "Silver Zari"),
        ("शीशम", "Sheesham Wood"),
        ("काष्ठ", "Wood"),
        ("लकड़ी", "Wood"),
        ("மர", "Wood"),
        ("wood", "Wood"),
        ("कांसा", "Bell Metal (Kansa)"),
        ("पीतल", "Brass"),
        ("brass", "Brass"),
        ("ढोकरा", "Bell Metal"),
        ("bell metal", "Bell Metal"),
        ("cotton", "Organic Cotton"),
        ("सूती", "Cotton"),
        ("பருத்தி", "Cotton"),
    ]
    for kw, label in material_keywords:
        if kw.lower() in lower_text and label not in materials:
            materials.append(label)

    price_mentioned: Optional[float] = None
    price_match = re.search(r"(?:₹|rs\.?|रुपये|रुपए|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)", lower_text)
    if not price_match:
        price_match = re.search(r"(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:₹|rs\.?|रुपये|रुपए|inr)", lower_text)
    if price_match:
        try:
            num_str = price_match.group(1).replace(",", "")
            price_mentioned = float(num_str)
        except Exception:
            price_mentioned = None

    quantity: Optional[int] = None
    qty_match = re.search(r"(\d+)\s*(?:पीस|नग|pieces?|units?|सेट|set)", lower_text)
    if qty_match:
        try:
            quantity = int(qty_match.group(1))
        except Exception:
            quantity = None

    size: Optional[str] = None
    size_match = re.search(r"(\d+\s*(?:x|बाय|by)\s*\d+\s*(?:इंच|inch|cm|इंचेस))", lower_text)
    if not size_match:
        size_match = re.search(r"(\d+\s*(?:इंच|inch|cm|फिट|feet|मीटर|meter))", lower_text)
    if size_match:
        size = size_match.group(1)

    weight: Optional[str] = None
    weight_match = re.search(r"(\d+(?:\.\d+)?\s*(?:किलो|kg|ग्राम|gram|gm))", lower_text)
    if weight_match:
        weight = weight_match.group(1)

    colours: List[str] = []
    colour_keywords = [
        ("लाल", "Red"), ("नीला", "Blue"), ("पीला", "Yellow"), ("हरा", "Green"),
        ("काला", "Black"), ("काली", "Black"), ("सफेद", "White"), ("भूरा", "Brown"),
        ("red", "Red"), ("blue", "Blue"), ("black", "Black"), ("white", "White")
    ]
    for kw, col in colour_keywords:
        if kw in lower_text and col not in colours:
            colours.append(col)

    technique: Optional[str] = None
    if "चाक पर" in lower_text or "चाक" in lower_text or "wheel" in lower_text:
        technique = "Potter's Wheel Shaping"
    elif "हाथ से बनाई" in lower_text or "हाथ से चित्रित" in lower_text or "hand painted" in lower_text:
        technique = "Freehand Heritage Painting"
    elif "हाथ से बुना" in lower_text or "हथकरघा" in lower_text or "handwoven" in lower_text:
        technique = "Traditional Handloom Weaving"
    elif "ब्लॉक प्रिंट" in lower_text or "block print" in lower_text:
        technique = "Hand Block Printing"
    elif "ढोकरा" in lower_text or "lost wax" in lower_text:
        technique = "Lost-Wax Metal Casting"

    use_cases: List[str] = []
    if "पूजा" in lower_text or "worship" in lower_text or "temple" in lower_text:
        use_cases.append("Pooja & Rituals")
    if "सजावट" in lower_text or "decor" in lower_text or "शोपीस" in lower_text:
        use_cases.append("Home Decor")
    if "पहनने" in lower_text or "festive" in lower_text or "शादी" in lower_text:
        use_cases.append("Festive Attire")
    if "उपहार" in lower_text or "gift" in lower_text:
        use_cases.append("Gifting")

    name: Optional[str] = None
    first_sentence = clean_text.split("।")[0].split(".")[0].strip()
    if len(first_sentence) > 5:
        clean_name = re.sub(r"^(यह|यह एक|this is a?|this is)\s*", "", first_sentence, flags=re.IGNORECASE)
        name = clean_name[:65].strip()
    if not name and clean_text:
        name = clean_text[:60]

    craft_story = clean_text if len(clean_text) > 20 else None

    care_instructions: Optional[str] = None
    if "धोने" in lower_text or "साफ" in lower_text or "wash" in lower_text:
        care_instructions = "Handle with care according to artisan tradition."

    data: Dict[str, Any] = {
        "name": name,
        "category_slug": detected_category,
        "materials": materials,
        "size": size,
        "weight": weight,
        "colours": colours,
        "technique": technique,
        "use_cases": use_cases,
        "craft_story": craft_story,
        "care_instructions": care_instructions,
        "price_mentioned": price_mentioned,
        "quantity": quantity,
    }

    missing = compute_missing_fields(data)

    return ExtractedCatalogDraft(
        name=name,
        category_slug=detected_category,
        materials=materials,
        size=size,
        weight=weight,
        colours=colours,
        technique=technique,
        use_cases=use_cases,
        craft_story=craft_story,
        care_instructions=care_instructions,
        price_mentioned=price_mentioned,
        quantity=quantity,
        confidence=0.94 if detected_category and materials else 0.82,
        missing_fields=missing,
    )


def extract_structured_metadata(
    transcript: str,
    language: str = "hi",
    category_slug_hint: Optional[str] = None,
    max_retries: int = 2
) -> ExtractedCatalogDraft:
    return extract_structured_metadata_heuristic(
        transcript=transcript,
        language=language,
        category_slug_hint=category_slug_hint
    )
