"""
Domain-Specific Craft Knowledge Base and RAG Retrieval Engine for Artifex.
Covers 9 core areas:
1. Indian handicraft categories
2. Craft names and regional GI tags
3. Authentic materials (terracotta, silk, brass, etc.)
4. Traditional tools & artisan techniques
5. Product terminology
6. Measurement terminology
7. Trilingual vocabulary (English, Hindi, Tamil)
8. Verified artisan descriptions
9. Field definitions for cataloging
"""

import math
import re
from typing import Any, Dict, List, Optional, Tuple
from pydantic import BaseModel, Field

# Trilingual Craft Term Entity
class CraftEntity(BaseModel):
    id: str
    category: str
    name_en: str
    name_hi: str
    name_ta: str
    synonyms: List[str]
    materials: List[str]
    tools_techniques: List[str]
    typical_products: List[str]
    regional_cluster: str
    description: str

# Comprehensive Handicraft Domain Knowledge Base
CRAFT_KNOWLEDGE_BASE: List[CraftEntity] = [
    CraftEntity(
        id="craft-terracotta",
        category="Pottery & Ceramics",
        name_en="Gorakhpur Terracotta Pottery",
        name_hi="गोरखपुर टेराकोटा मिट्टी के बर्तन",
        name_ta="கோரக்பூர் டெரகோட்டா மண்பாண்டம்",
        synonyms=["terracotta", "clay pot", "mitti", "kalash", "matka", "diya", "surahi", "clay elephant", "களிமண்", "மண்பாண்டம்", "टेराकोटा", "मिट्टी"],
        materials=["alluvial clay", "natural earth pigment", "river silt", "organic glaze"],
        tools_techniques=["potters wheel (chaak)", "open kiln firing", "hand carving", "burnishing"],
        typical_products=["kalash", "water pot (matka)", "diya", "elephant figurine", "planter", "decorative vase"],
        regional_cluster="Gorakhpur, Uttar Pradesh (GI Tagged)",
        description="Ancient earthen pottery handcrafted from alluvial river clay, kiln-fired with distinctive natural red-orange terracotta finish."
    ),
    CraftEntity(
        id="craft-madhubani",
        category="Paintings & Wall Art",
        name_en="Madhubani Folk Painting",
        name_hi="मधुबनी लोक चित्रकला",
        name_ta="மதுபானி பாரம்பரிய ஓவியம்",
        synonyms=["madhubani", "mithila painting", "tree of life", "folk art", "मधुबनी", "मिथिला", "மதுபானி"],
        materials=["handmade paper", "tussar silk", "bamboo twig nib", "natural organic dyes", "soot", "indigo", "turmeric"],
        tools_techniques=["fine line drawing", "double border sketching", "natural pigment filling", "kachni & bharni"],
        typical_products=["wall hanging", "framed artwork", "silk stole", "scroll painting", "greeting card"],
        regional_cluster="Mithila, Bihar (GI Tagged)",
        description="Folk painting featuring geometric patterns, flora, fauna, and Hindu mythologies painted using twigs, fingers, and matchsticks."
    ),
    CraftEntity(
        id="craft-channapatna",
        category="Woodwork & Toys",
        name_en="Channapatna Lacquerware Wooden Toys",
        name_hi="चन्नपट्टण लकड़ी के खिलौने",
        name_ta="சன்னபட்டணா மர பொம்மைகள்",
        synonyms=["channapatna", "wooden toy", "lacquer toy", "stacking rings", "चन्नपट्टण", "மர பொம்மை", "சன்னபட்டணா"],
        materials=["hale mara wood (ivory wood)", "natural vegetable dyes", "organic shellac", "tamarind seed powder"],
        tools_techniques=["wood lathe turning", "lacquer coating", "screw palm leaf polishing"],
        typical_products=["stacking rings", "pull-along animal", "nesting dolls", "beaded necklace", "chess set"],
        regional_cluster="Ramanagara, Karnataka (GI Tagged)",
        description="Child-safe non-toxic wooden toys turned on lathes and colored using vegetable-dyed organic lacquer."
    ),
    CraftEntity(
        id="craft-kanchipuram",
        category="Handloom & Textiles",
        name_en="Kanchipuram Pure Silk Handloom",
        name_hi="कांचीपुरम शुद्ध रेशमी हथकरघा",
        name_ta="காஞ்சிபுரம் பட்டு கைத்தறி",
        synonyms=["kanchipuram", "kanjeevaram", "silk saree", "korvai", "pure zari", "பட்டுப் புடவை", "कांचीवरम", "रेशम"],
        materials=["mulberry silk", "pure silver zari", "gold dipped thread", "natural dyes"],
        tools_techniques=["handloom weaving", "korvai interlocking border", "petni technique", "three-shuttle weaving"],
        typical_products=["silk saree", "dupatta", "brocade stole", "wedding drape"],
        regional_cluster="Kanchipuram, Tamil Nadu (GI Tagged)",
        description="Heavy lustrous silk woven with contrasting borders interlocked using the ancient Korvai technique and authentic silver zari."
    ),
    CraftEntity(
        id="craft-dhokra",
        category="Metal Casting & Bell Metal",
        name_en="Dhokra Bell Metal Lost-Wax Casting",
        name_hi="ढोकरा धातु घंटी ढलाई",
        name_ta="டோக்ரா வெண்கல வார்ப்பு",
        synonyms=["dhokra", "dokra", "bell metal", "brass idol", "lost wax", "ढोकरा", "कांसा", "வெண்கலம்"],
        materials=["brass scrap", "bronze", "beeswax", "red river clay", "rice husk"],
        tools_techniques=["lost-wax casting (cire perdue)", "clay mould building", "furnace casting"],
        typical_products=["tribal figurine", "horse and rider", "candle stand", "oil lamp (diya)", "wall panel"],
        regional_cluster="Bastar, Chhattisgarh & West Bengal (GI Tagged)",
        description="Non-ferrous metal casting using the ancient lost-wax technique, known for rustic, primitive tribal motifs and hollow casting."
    ),
    CraftEntity(
        id="craft-kalamkari",
        category="Handloom & Textiles",
        name_en="Kalamkari Hand-Printed Textile",
        name_hi="कलमकारी हाथ से छपा कपड़ा",
        name_ta="கலம்காரி கை அச்சு துணி",
        synonyms=["kalamkari", "srikalahasti", "pen craft", "block print", "कलमकारी", "கலம்காரி"],
        materials=["cotton fabric", "tamarind pen", "fermented jaggery", "myrobalan", "natural indigo", "madder root"],
        tools_techniques=["freehand bamboo pen drawing", "vegetable dye resist bath", "river flowing water washing"],
        typical_products=["saree", "dupatta", "bedspread", "table runner", "wall scroll"],
        regional_cluster="Srikalahasti & Machilipatnam, Andhra Pradesh (GI Tagged)",
        description="Cotton textile art featuring mythological narratives hand-drawn using bamboo kalam and dyed with 100% organic vegetable colors."
    ),
    CraftEntity(
        id="craft-bluepottery",
        category="Pottery & Ceramics",
        name_en="Jaipur Blue Pottery",
        name_hi="जयपुर ब्लू पॉटरी",
        name_ta="ஜெய்ப்பூர் நீல மண்பாண்டம்",
        synonyms=["blue pottery", "jaipur pottery", "quartz pottery", "ब्लू पॉटरी", "நீல பாண்டம்"],
        materials=["quartz powder", "fullers earth (multani mitti)", "glass cullet", "copper oxide", "gum"],
        tools_techniques=["low firing", "dough moulding without clay", "freehand brush glazing"],
        typical_products=["decorative plate", "ceramic coaster", "door knob", "tile", "flower vase"],
        regional_cluster="Jaipur, Rajasthan (GI Tagged)",
        description="Clay-free pottery made from powdered quartz, glazed with rich Persian blue and turquoise floral arabesques."
    ),
    CraftEntity(
        id="craft-bidriware",
        category="Metal Casting & Bell Metal",
        name_en="Bidriware Silver Inlay Metal Craft",
        name_hi="बिदरीवेयर चांदी की नक्काशी",
        name_ta="பித்ரிவேர் வெள்ளி வேலைப்பாடு",
        synonyms=["bidriware", "bidri", "silver inlay", "zinc copper alloy", "बिदरी", "பித்ரி"],
        materials=["zinc alloy", "copper", "pure silver sheet/wire", "soil from Bidar fort (potassium nitrate)"],
        tools_techniques=["chasing", "inlay wire embedding", "blackening with ancient fort soil"],
        typical_products=["hookah base", "vase", "jewelry box", "coasters", "cufflinks"],
        regional_cluster="Bidar, Karnataka (GI Tagged)",
        description="Striking black metal craft made from blackened zinc alloy inlaid with pure geometric silver wire engravings."
    )
]

# Field Definition Specifications
FIELD_STEP_MAP = {
    1: {"name": "product_name", "type": "string", "prompt": "What is the name of your craft?"},
    2: {"name": "category", "type": "string", "prompt": "Which craft category does it belong to?"},
    3: {"name": "materials", "type": "list", "prompt": "What raw materials and dyes were used?"},
    4: {"name": "dimensions", "type": "object", "prompt": "What are the dimensions and weight?"},
    5: {"name": "story", "type": "string", "prompt": "What is the cultural narrative or history?"},
}

class StructuredFieldExtraction(BaseModel):
    field: str
    value: Any
    source_transcript: str
    confidence: float = Field(ge=0.0, le=1.0)
    needs_confirmation: bool = False
    retrieved_context: Optional[str] = None


class CraftKnowledgeRAG:
    """
    RAG retrieval engine for Indian craft terminology.
    Employs token overlap, synonym expansion, and trilingual keyword matching.
    """

    def __init__(self):
        self.entities = CRAFT_KNOWLEDGE_BASE

    def retrieve_context(
        self,
        query: str,
        category_hint: Optional[str] = None,
        language: str = "en",
        top_k: int = 3
    ) -> List[Tuple[CraftEntity, float]]:
        """
        Retrieves top-K most relevant craft entities with relevance scoring.
        """
        if not query or not query.strip():
            return [(self.entities[0], 0.5)]

        q_lower = query.lower()
        q_words = set(re.findall(r"\w+", q_lower))

        scored: List[Tuple[CraftEntity, float]] = []

        for entity in self.entities:
            score = 0.0

            # Match synonyms
            for syn in entity.synonyms:
                s_lower = syn.lower()
                if s_lower in q_lower:
                    score += 2.0
                elif any(w in s_lower for w in q_words if len(w) > 3):
                    score += 1.0

            # Match materials
            for mat in entity.materials:
                m_lower = mat.lower()
                if m_lower in q_lower or any(w in m_lower for w in q_words if len(w) > 3):
                    score += 1.5

            # Match products
            for prod in entity.typical_products:
                p_lower = prod.lower()
                if p_lower in q_lower or any(w in p_lower for w in q_words if len(w) > 3):
                    score += 1.5

            # Category hint match
            if category_hint and category_hint.lower() in entity.category.lower():
                score += 1.0

            if score > 0:
                # Normalize score between 0.1 and 1.0
                norm_score = min(1.0, round(score / 5.0, 3))
                scored.append((entity, norm_score))

        # Sort by relevance descending
        scored.sort(key=lambda x: x[1], reverse=True)

        if not scored:
            # Fallback to category match or top default
            return [(self.entities[0], 0.3)]

        return scored[:top_k]

    def format_retrieved_prompt(self, scored_entities: List[Tuple[CraftEntity, float]]) -> str:
        """Formats retrieved entities into structured context for LLM prompt."""
        lines = []
        for ent, score in scored_entities:
            lines.append(
                f"- Craft: {ent.name_en} ({ent.name_hi} / {ent.name_ta})\n"
                f"  Category: {ent.category} | Cluster: {ent.regional_cluster}\n"
                f"  Authentic Materials: {', '.join(ent.materials)}\n"
                f"  Typical Terminology: {', '.join(ent.typical_products)}\n"
                f"  Techniques: {', '.join(ent.tools_techniques)}"
            )
        return "\n".join(lines)


# Global singleton instance
craft_rag = CraftKnowledgeRAG()
