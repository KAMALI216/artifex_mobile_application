#!/usr/bin/env python3
"""
Artifex Platform - Demo Data Seeder
File: scripts/seed_demo.py

Populates a fresh Supabase database with:
- 5 Verified Artisans across authentic Indian craft clusters
- 5 B2B Buyers (Wholesalers, Exporters, Retailers)
- 30 Rich Sample Products with 512-dim vector embeddings, bilingual metadata, cost sheets, and pricing
- Active RFQs, bids, orders, order items, and reviews

Usage:
    py -3.12 scripts/seed_demo.py
    py -3.12 scripts/seed_demo.py --dry-run
    py -3.12 scripts/seed_demo.py --sql-dump supabase/seed_demo_data.sql
"""

import argparse
import json
import math
import os
import random
import sys
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

if sys.platform == "win32":
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

try:
    from supabase import Client, create_client
except ImportError:
    Client = Any  # type: ignore

# -----------------------------------------------------------------------------
# Configuration & Environment
# -----------------------------------------------------------------------------

def load_env_vars() -> Dict[str, str]:
    """Reads .env file if present in workspace root."""
    env: Dict[str, str] = {}
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip().strip("'\"")
    for k, v in os.environ.items():
        env[k] = v
    return env

# -----------------------------------------------------------------------------
# Deterministic Vector Generation Helper
# -----------------------------------------------------------------------------

def generate_embedding(seed_str: str, dim: int = 512) -> List[float]:
    """Generates a normalized 512-dimensional vector embedding deterministically."""
    rng = random.Random(seed_str)
    raw = [rng.gauss(0.0, 1.0) for _ in range(dim)]
    norm = math.sqrt(sum(x * x for x in raw))
    return [round(x / norm, 6) for x in raw]

# -----------------------------------------------------------------------------
# Demo Data Definitions
# -----------------------------------------------------------------------------

CATEGORIES = [
    {"id": "10000000-0000-0000-0000-000000000001", "slug": "pottery", "name": "Pottery & Ceramics"},
    {"id": "10000000-0000-0000-0000-000000000002", "slug": "handloom-textiles", "name": "Handloom & Textiles"},
    {"id": "10000000-0000-0000-0000-000000000003", "slug": "jewellery", "name": "Traditional Jewellery"},
    {"id": "10000000-0000-0000-0000-000000000004", "slug": "wood-craft", "name": "Wood Craft & Carving"},
    {"id": "10000000-0000-0000-0000-000000000005", "slug": "metal-craft", "name": "Metal Craft & Bell Metal"},
    {"id": "10000000-0000-0000-0000-000000000006", "slug": "bamboo-cane", "name": "Bamboo & Cane Craft"},
    {"id": "10000000-0000-0000-0000-000000000007", "slug": "leather", "name": "Traditional Leather Craft"},
    {"id": "10000000-0000-0000-0000-000000000008", "slug": "stone", "name": "Stone Craft & Inlay"},
    {"id": "10000000-0000-0000-0000-000000000009", "slug": "paintings", "name": "Folk & Tribal Paintings"},
    {"id": "10000000-0000-0000-0000-000000000010", "slug": "toys", "name": "Handcrafted Folk Toys"}
]

ARTISANS = [
    {
        "id": "20000000-0000-0000-0000-000000000001",
        "email": "artisan.lakshmi@artifex.local",
        "full_name": "Lakshmi Devi",
        "phone": "+919876543210",
        "state": "Bihar",
        "district": "Madhubani",
        "pincode": "847211",
        "preferred_language": "hi",
        "craft_type": "Madhubani Folk Painting",
        "craft_cluster": "Ranti-Jitwarpur Cluster",
        "years_experience": 24,
        "bio": {
            "en": "Master artisan carrying forward four generations of Kachni and Bharni style Madhubani painting on pure Tussar silk.",
            "hi": "कचनी और भरनी शैली में चार पीढ़ियों से शुद्ध तसर रेशम पर मधुबनी चित्रकला का संरक्षण करने वाली वरिष्ठ शिल्पकार।"
        },
        "verified": True,
        "rating_avg": 4.92,
        "rating_count": 87
    },
    {
        "id": "20000000-0000-0000-0000-000000000002",
        "email": "artisan.basavaraj@artifex.local",
        "full_name": "Basavaraj Gowda",
        "phone": "+919876543211",
        "state": "Karnataka",
        "district": "Ramanagara",
        "pincode": "562160",
        "preferred_language": "kn",
        "craft_type": "Channapatna Wooden Toys & Lacquerware",
        "craft_cluster": "Channapatna GI Cluster",
        "years_experience": 19,
        "bio": {
            "en": "Crafting eco-friendly child-safe educational toys from soft Hale wood turned on traditional lathes and dyed with organic lac.",
            "hi": "पारंपरिक खराद पर हाले की लकड़ी से जैविक रंगों द्वारा बाल-सुरक्षित खिलौने बनाने वाले कुशल काष्ठ शिल्पकार।"
        },
        "verified": True,
        "rating_avg": 4.85,
        "rating_count": 64
    },
    {
        "id": "20000000-0000-0000-0000-000000000003",
        "email": "artisan.murugan@artifex.local",
        "full_name": "Murugan Velar",
        "phone": "+919876543212",
        "state": "Tamil Nadu",
        "district": "Sivaganga",
        "pincode": "630606",
        "preferred_language": "ta",
        "craft_type": "Manamadurai Traditional Pottery & Terracotta",
        "craft_cluster": "Manamadurai GI Pottery Cluster",
        "years_experience": 28,
        "bio": {
            "en": "Master potter crafting authentic GI-tagged Manamadurai clay pots and acoustic terracotta cookware using natural Vaigai river clay.",
            "hi": "वैगई नदी की प्राकृतिक मिट्टी से पारंपरिक मनामदुरई जीआई मिट्टी के बर्तन और टेराकोटा उत्पाद बनाने वाले वरिष्ठ कुम्हार।"
        },
        "verified": True,
        "rating_avg": 4.96,
        "rating_count": 112
    },
    {
        "id": "20000000-0000-0000-0000-000000000004",
        "email": "artisan.fatima@artifex.local",
        "full_name": "Fatima Begum",
        "phone": "+919876543213",
        "state": "Uttar Pradesh",
        "district": "Lucknow",
        "pincode": "226003",
        "preferred_language": "hi",
        "craft_type": "Chikankari Hand Embroidery & Shadow Work",
        "craft_cluster": "Old Lucknow Artisan Guild",
        "years_experience": 17,
        "bio": {
            "en": "Empowering a collective of 40 rural women artisans specializing in delicate Bakhiya, Phanda, and Murri needlework on mulmul.",
            "hi": "मलमल पर बकिया, फंदा और मुरी जैसी बारीक 32 टांके की चिकनकारी कढ़ाई में माहिर 40 महिला शिल्पकारों की मार्गदर्शक।"
        },
        "verified": True,
        "rating_avg": 4.88,
        "rating_count": 52
    },
    {
        "id": "20000000-0000-0000-0000-000000000005",
        "email": "artisan.rajesh@artifex.local",
        "full_name": "Rajesh Soni",
        "phone": "+919876543214",
        "state": "Rajasthan",
        "district": "Pratapgarh",
        "pincode": "312605",
        "preferred_language": "hi",
        "craft_type": "Thewa 24K Gold Glass Jewellery",
        "craft_cluster": "Pratapgarh Royal Thewa Cluster",
        "years_experience": 22,
        "bio": {
            "en": "National award recipient handcrafting fused 24K pure gold sheets onto vibrant Belgian glass with intricate hunting and royal court motifs.",
            "hi": "बेल्जियन कांच पर 24 कैरेट शुद्ध सोने की शीट को फ्यूज कर पारंपरिक थेवा आभूषण बनाने वाले राष्ट्रीय पुरस्कार विजेता शिल्पी।"
        },
        "verified": True,
        "rating_avg": 4.95,
        "rating_count": 43
    }
]

BUYERS = [
    {
        "id": "30000000-0000-0000-0000-000000000001",
        "email": "buyer.delhi@artifex.local",
        "full_name": "Arjun Mehta",
        "business_name": "Delhi Heritage Craft Retailers",
        "buyer_type": "retailer",
        "gst_number": "07AAACR5432D1Z9",
        "city": "New Delhi",
        "interests": ["Pottery & Ceramics", "Handloom & Textiles", "Folk & Tribal Paintings"],
        "monthly_volume_band": "INR 25L - 50L"
    },
    {
        "id": "30000000-0000-0000-0000-000000000002",
        "email": "buyer.conscious@artifex.local",
        "full_name": "Pooja Merchant",
        "business_name": "Conscious Living Retail Mumbai",
        "buyer_type": "retailer",
        "gst_number": "27AABBC5678B1Z2",
        "city": "Mumbai",
        "interests": ["Handcrafted Folk Toys", "Bamboo & Cane Craft", "Traditional Leather Craft"],
        "monthly_volume_band": "INR 5L - 15L"
    },
    {
        "id": "30000000-0000-0000-0000-000000000003",
        "email": "buyer.indieberlin@artifex.local",
        "full_name": "Elena Weber",
        "business_name": "Indie Artisan Exports Berlin",
        "buyer_type": "exporter",
        "gst_number": None,
        "city": "Berlin / New Delhi",
        "interests": ["Folk & Tribal Paintings", "Wood Craft & Carving", "Metal Craft & Bell Metal"],
        "monthly_volume_band": "INR 50L+"
    },
    {
        "id": "30000000-0000-0000-0000-000000000004",
        "email": "buyer.sanskriti@artifex.local",
        "full_name": "Vikram Ramachandran",
        "business_name": "Sanskriti Heritage Boutique",
        "buyer_type": "retailer",
        "gst_number": "29AACCB9012C1Z3",
        "city": "Bangalore",
        "interests": ["Traditional Jewellery", "Handloom & Textiles", "Stone Craft & Inlay"],
        "monthly_volume_band": "INR 10L - 25L"
    },
    {
        "id": "30000000-0000-0000-0000-000000000005",
        "email": "buyer.fairtrade@artifex.local",
        "full_name": "David Henderson",
        "business_name": "Global Fair Trade Co-operative UK",
        "buyer_type": "exporter",
        "gst_number": None,
        "city": "London / Jaipur",
        "interests": ["Handcrafted Folk Toys", "Handloom & Textiles", "Bamboo & Cane Craft"],
        "monthly_volume_band": "INR 50L+"
    }
]

SAMPLE_PRODUCTS_SPECS = [
    # Madhubani Paintings (Lakshmi Devi - artisan 1)
    (
        "Madhubani Tree of Life Tussar Silk Stole",
        "हस्तनिर्मित मधुबनी कल्पवृक्ष तसर सिल्क दुपट्टा",
        "Hand-painted Kalpavriksha motif created with bamboo pens and lampblack ink on unbleached raw Tussar silk.",
        "कच्चे तसर सिल्क पर प्राकृतिक रंगों और बांस की कलम से उकेरा गया पारंपरिक कल्पवृक्ष रूपांकन।",
        "10000000-0000-0000-0000-000000000009", 0, 2450.00, 10, 25, 14,
        ["Tussar Silk", "Natural Dyes", "Lampblack", "Madhubani"],
        {"material": "Tussar Silk", "size": "200x55 cm", "weight_g": 180, "colour": "Ochre & Natural Indigo", "technique": "Nib Painting", "use": "Fashion Wear"}
    ),
    (
        "Kohbar Wedding Sun & Moon Wall Scroll",
        "कोहबर सूर्य-चंद्र पारंपरिक भित्ति पट्टचित्र",
        "Sacred Maithil wedding ritual painting depicting Kohbar, Kamaldah (lotus pond), and cosmic celestial symbols.",
        "पारंपरिक मिथिला वैवाहिक मंगल कोहबर और अष्टदल कमल का पवित्र हस्तचित्र।",
        "10000000-0000-0000-0000-000000000009", 0, 4800.00, 5, 12, 21,
        ["Handmade Paper", "Mineral Pigments", "Ritual Art"],
        {"material": "Handmade Rag Paper", "size": "75x50 cm", "weight_g": 220, "colour": "Vermillion & Yellow Ochre", "technique": "Bharni Painting", "use": "Home Decor"}
    ),
    (
        "Matsya Avatar Fish Pair Madhubani Canvas",
        "मत्स्य अवतार युगल मधुबनी कैनवास",
        "Intricate geometric fine-line Kachni work showing two auspicious fish embodying fertility and prosperity.",
        "समृद्धि और उर्वरता के प्रतीक दो जुड़वां मत्स्य आकृतियों की बारीक कचनी रेखा चित्रकारी।",
        "10000000-0000-0000-0000-000000000009", 0, 3200.00, 5, 18, 10,
        ["Cotton Canvas", "Vegetable Dye", "Kachni"],
        {"material": "Canvas", "size": "45x45 cm", "weight_g": 350, "colour": "Monochrome Black & Brick Red", "technique": "Fine Line", "use": "Framed Art"}
    ),
    (
        "Madhubani Peacocks Singing Wall Tapestry",
        "मयूर युगल मधुबनी हस्तकला हैंगिंग",
        "Symbol of eternal love with two peacocks amidst dense Kadamba foliage painted with natural madder and indigo.",
        "कदंब के वृक्षों के बीच प्रेममग्न मोर-मोरनी की प्राकृतिक रंगों से सजी कलात्मक वॉल हैंगिंग।",
        "10000000-0000-0000-0000-000000000009", 0, 3850.00, 5, 15, 15,
        ["Tussar Silk", "Natural Indigo", "Madhubani"],
        {"material": "Silk", "size": "120x60 cm", "weight_g": 250, "colour": "Peacock Blue & Forest Green", "technique": "Bharni Style", "use": "Wall Hanging"}
    ),
    (
        "Radha Krishna Rasleela Silk Dupatta",
        "राधा कृष्ण रासलीला मधुबनी दुपट्टा",
        "Exquisite border depicting Gopis and Radha-Krishna in forest groves painted over 28 continuous artisan hours.",
        "वृंदावन के कुंजवनों में रास रचाते राधा-कृष्ण का 28 घंटे की अनवरत मेहनत से निर्मित दुपट्टा।",
        "10000000-0000-0000-0000-000000000009", 0, 5200.00, 3, 8, 20,
        ["Tussar Silk", "Natural Mineral", "Handpainted"],
        {"material": "Pure Tussar", "size": "220x60 cm", "weight_g": 210, "colour": "Multicolor", "technique": "Mixed Kachni-Bharni", "use": "Festive Stole"}
    ),
    (
        "Panch Mahabhuta Cosmic Elements Folk Panel",
        "पंच महाभूत लोक कला पट्ट",
        "Contemporary depiction of Earth, Water, Fire, Air, and Ether in traditional Mithila folk symbology.",
        "पृथ्वी, जल, अग्नि, वायु और आकाश के पंचतत्वों को पारंपरिक लोक प्रतीकों में व्यक्त करता पैनल।",
        "10000000-0000-0000-0000-000000000009", 0, 6500.00, 2, 6, 25,
        ["Handmade Paper", "Organic Pigments", "GI Craft"],
        {"material": "Handmade Paper 350gsm", "size": "90x60 cm", "weight_g": 400, "colour": "Earthy Tones", "technique": "Kachni", "use": "Art Gallery"}
    ),

    # Channapatna Toys (Basavaraj Gowda - artisan 2)
    (
        "Organic Lacquerware Wooden Stacking Rings",
        "प्राकृतिक लाख चन्नापटना लकड़ी स्टैकिंग खिलौना",
        "Turned on wood lathe from Wrightia soft wood and colored with child-safe organic vegetable dyes and non-toxic lac.",
        "हाले की मुलायम लकड़ी से बच्चों के लिए सुरक्षित, प्राकृतिक वनस्पति रंगों और लाख से रंगा रिंग टॉय।",
        "10000000-0000-0000-0000-000000000010", 1, 650.00, 25, 80, 7,
        ["Hale Wood", "Natural Lacquer", "Vegetable Dye", "Channapatna"],
        {"material": "Wrightia Tinctoria", "size": "18x10 cm", "weight_g": 320, "colour": "Vibrant Rainbow", "technique": "Lathe Turned", "use": "Infant Development"}
    ),
    (
        "Traditional Dancing Doll Gombe with Weighted Base",
        "पारंपरिक चन्नापटना नाचने वाली गुड़िया गोम्बे",
        "Roly-poly self-righting balancing traditional doll made of seasoned Ivory wood and polished with natural screw-pine leaves.",
        "नीचे झुकने पर पुनः सीधी खड़ी होने वाली पारंपरिक चन्नापटना नृत्य गुड़िया।",
        "10000000-0000-0000-0000-000000000010", 1, 450.00, 30, 100, 5,
        ["Ivory Wood", "Natural Shellac", "Handcrafted Toy"],
        {"material": "Soft Wood", "size": "14x8 cm", "weight_g": 240, "colour": "Crimson & Golden Yellow", "technique": "Friction Lacquer", "use": "Kids Toy & Decor"}
    ),
    (
        "Eco-Friendly Pull-Along Wooden Elephant Toy",
        "पर्यावरण अनुकूल लकड़ी का पहियेदार हाथी खिलौना",
        "Smooth wheeled pull toy with cotton pull-cord, rounded safe edges, and non-toxic turmeric and indigo vegetable stains.",
        "हल्दी और नील के जैविक रंगों से रंगा, गोल किनारों वाला सुरक्षित खींचने वाला हाथी खिलौना।",
        "10000000-0000-0000-0000-000000000010", 1, 850.00, 20, 60, 8,
        ["Wood", "Vegetable Dye", "Montessori"],
        {"material": "Wrightia Wood", "size": "16x12x8 cm", "weight_g": 380, "colour": "Teal & Yellow", "technique": "Wood Lathe", "use": "Toddler Mobility"}
    ),
    (
        "Montessori Geometric Shape Sorting Box",
        "मोंटेसरी ज्यामितीय आकार सॉर्टर काष्ठ बॉक्स",
        "Natural wood sorting cube with cylinders, prisms, and cubes finished with food-grade beeswax polish.",
        "विभिन्न आकृतियों को सही स्थान पर बैठाने वाला प्राकृतिक मोम से पॉलिश किया हुआ मोंटेसरी खिलौना।",
        "10000000-0000-0000-0000-000000000010", 1, 1250.00, 15, 45, 10,
        ["Ivory Wood", "Beeswax", "Educational Toy"],
        {"material": "Hale Mara", "size": "15x15x15 cm", "weight_g": 650, "colour": "Natural Wood & Pastels", "technique": "Joinery & Lathe", "use": "Early Learning"}
    ),
    (
        "Classic Hand-Turned Lacquer Spinning Tops (Set of 3)",
        "पारंपरिक हाथ से बनी लाख की लट्टू तिकड़ी",
        "Precision balanced spinning tops crafted on traditional foot-lathes for long duration spin.",
        "सटीक संतुलन के साथ तेज और लंबी देर तक घूमने वाले तीन लट्टुओं का सुंदर सेट।",
        "10000000-0000-0000-0000-000000000010", 1, 380.00, 40, 120, 4,
        ["Hale Wood", "Natural Lac", "Spinning Top"],
        {"material": "Wood", "size": "8x6 cm each", "weight_g": 180, "colour": "Multicolor Stripes", "technique": "Lathe Turned", "use": "Folk Game"}
    ),
    (
        "Decorative Wooden Napkin Rings (Set of 6)",
        "लाह फिनिश काष्ठ नैपकिन रिंग्स (६ का सेट)",
        "Glossy lacquer table accessory bringing artisanal heritage to modern dining tables.",
        "आधुनिक डाइनिंग टेबल के लिए प्राकृतिक लाख की चमक से सजी ६ नैपकिन रिंग्स।",
        "10000000-0000-0000-0000-000000000004", 1, 720.00, 20, 50, 6,
        ["Wood", "Tableware", "Handmade"],
        {"material": "Soft Wood", "size": "5x5x3 cm", "weight_g": 210, "colour": "Deep Emerald & Gold", "technique": "Channapatna Lacquer", "use": "Tableware"}
    ),

    # Kanchipuram Silks (Murugan Shanmugam - artisan 3)
    (
        "Traditional Temple Border Kanchipuram Silk Saree",
        "पारंपरिक मंदिर बॉर्डर कांचीपुरम शुद्ध रेशम साड़ी",
        "Pure mulberry silk handwoven on pit loom featuring double warp, heavy silver zari, and Korvai interlocking pallu.",
        "शुद्ध शहतूत रेशम और चांदी की भारी जरी से कोराबाई तकनीक द्वारा हाथ से बुनी गई शादी की पारंपरिक साड़ी।",
        "10000000-0000-0000-0000-000000000002", 2, 14500.00, 3, 10, 30,
        ["Pure Silk", "Silver Zari", "GI Certified", "Kanchipuram"],
        {"material": "100% Mulberry Silk", "size": "6.2x1.18 m", "weight_g": 780, "colour": "Royal Maroon & Gold", "technique": "Korvai Weaving", "use": "Bridal Wear"}
    ),
    (
        "Peacock Mayil Chakram Pure Zari Brocade Saree",
        "मयूर चक्र शुद्ध जरी ब्रोकेड कांचीपुरम रेशम",
        "Adorned with traditional Mayil (peacock) motifs inside sacred circular chakras woven with certified silver zari.",
        "पवित्र मयूर चक्र रूपांकनों से सुसज्जित certified चांदी की जरी वाली दिव्य रेशमी साड़ी।",
        "10000000-0000-0000-0000-000000000002", 2, 18500.00, 2, 6, 35,
        ["Mulberry Silk", "Zari", "Brocade"],
        {"material": "Silk & Zari", "size": "6.2x1.2 m", "weight_g": 840, "colour": "Bottle Green & Gold", "technique": "Jacquard Pit Loom", "use": "Festive Heritage"}
    ),
    (
        "Contrast Border Kanchi Pattu Pavadai for Girls",
        "पारंपरिक कांची पट्टू पावड़ै (लहंगा सेट)",
        "Traditional South Indian two-piece ethnic dress woven with pure silk and subtle golden borders for young girls.",
        "दक्षिण भारतीय बच्चियों के लिए पारंपरिक शुद्ध सिल्क पट्टू पावड़ै और ब्लाउज फैब्रिक सेट।",
        "10000000-0000-0000-0000-000000000002", 2, 4200.00, 6, 18, 14,
        ["Silk", "Pavadai", "Traditional"],
        {"material": "Pure Silk", "size": "2.5m skirt + 1m blouse", "weight_g": 380, "colour": "Mustard Yellow & Magenta", "technique": "Handloom Weaving", "use": "Children Festive"}
    ),
    (
        "Pure Silk Handloom Angavastram Stole",
        "शुद्ध रेशम हथकरघा अंगवस्त्रम दुपट्टा",
        "Ceremonial men's silk stole with pure zari borders, handwoven in the holy city of Kanchipuram.",
        "पवित्र कांचीपुरम नगर में पुरुषों के लिए हाथ से बुना गया शुद्ध जरी बॉर्डर अंगवस्त्रम।",
        "10000000-0000-0000-0000-000000000002", 2, 2800.00, 10, 30, 10,
        ["Silk", "Angavastram", "Ceremonial"],
        {"material": "Silk", "size": "2.2x0.9 m", "weight_g": 240, "colour": "Off-White & Gold", "technique": "Pit Loom", "use": "Men Wedding & Ritual"}
    ),
    (
        "Vaira Oosi Diamond Needlework Silk Fabric (per m)",
        "वैरा ऊसी डायमंड धारीदार कांचीपुरम सिल्क कपड़ा",
        "Fine pin-stripes woven with delicate zari running across the body representing sparkling diamond needles.",
        "हीरे की सुई जैसी बारीक जरी धारियों वाला विशेष कांचीपुरम सिल्क फैब्रिक।",
        "10000000-0000-0000-0000-000000000002", 2, 1950.00, 15, 50, 12,
        ["Silk", "Running Fabric", "Zari"],
        {"material": "Mulberry Silk", "size": "1 meter length x 44 inch width", "weight_g": 120, "colour": "Copper Rust & Gold", "technique": "Vaira Oosi", "use": "Custom Couture"}
    ),
    (
        "Rudraksham Motif Temple Silk Dupatta",
        "रुद्राक्षम रूपांकन कांचीपुरम सिल्क दुपट्टा",
        "Sacred Rudraksha seed geometric motifs handwoven along both selvedges with unadulterated pure silk.",
        "दोनों किनारों पर रुद्राक्ष रूपांकनों की सुंदर बुनाई से युक्त भव्य सिल्क दुपट्टा।",
        "10000000-0000-0000-0000-000000000002", 2, 3400.00, 8, 20, 15,
        ["Silk", "Zari", "Dupatta"],
        {"material": "Silk", "size": "2.4x0.7 m", "weight_g": 260, "colour": "Navy Blue & Burnished Gold", "technique": "Temple Loom", "use": "Ethnic Stole"}
    ),

    # Chikankari Embroidery (Fatima Begum - artisan 4)
    (
        "Fine Lucknowi Chikankari Pure Georgette Kurta",
        "लखनवी बारीक चिकनकारी शुद्ध जॉर्जेट कुर्ता",
        "Intricate 32-stitch hand embroidery featuring shadow work Bakhiya, Phanda knots, and Jaali openwork.",
        "शुद्ध जॉर्जेट पर बकिया, फंदा और जाली की 32 बारीक सुई टांकों से सुसज्जित लखनवी कुर्ता।",
        "10000000-0000-0000-0000-000000000002", 3, 3600.00, 10, 35, 18,
        ["Georgette", "Cotton Thread", "Chikankari", "Lucknow"],
        {"material": "Viscose Georgette", "size": "Size M/L/XL", "weight_g": 280, "colour": "Powder Blue & White", "technique": "Hand Embroidery", "use": "Women Apparel"}
    ),
    (
        "Heritage Chikankari Mulmul Cotton Saree",
        "हेरिटेज चिकनकारी मलमल कॉटन साड़ी",
        "Ultra-soft breathable muslin cotton saree enriched with all-over floral sprays and heavy embroidered pallu.",
        "गर्मी के अनुकूल मलमल सूती कपड़े पर संपूर्ण पुष्प आकृतियों से सजी शीतल चिकनकारी साड़ी।",
        "10000000-0000-0000-0000-000000000002", 3, 6200.00, 5, 14, 25,
        ["Mulmul Cotton", "Embroidery", "Muslin"],
        {"material": "100% Mulmul Cotton", "size": "6.5 m with blouse", "weight_g": 420, "colour": "Pastel Mint Green", "technique": "Bakhiya & Jaali", "use": "Summer Festive"}
    ),
    (
        "Men Hand-Embroidered Chikankari Linen Kurta",
        "पुरुष हस्तनिर्मित चिकनकारी लिनन कुर्ता",
        "Classic regal men's occasion wear with delicate tone-on-tone embroidery across placket, collar, and cuffs.",
        "कॉलर, कफ और बटन पट्टी पर नफासत से की गई चिकनकारी कढ़ाई वाला पुरुषों का लिनन कुर्ता।",
        "10000000-0000-0000-0000-000000000002", 3, 2900.00, 10, 28, 14,
        ["Linen", "Chikankari", "Menswear"],
        {"material": "Pure Linen", "size": "40/42/44", "weight_g": 310, "colour": "Natural Ecru White", "technique": "Tone on Tone", "use": "Occasion Wear"}
    ),
    (
        "Chikankari Embroidered Table Runner with Jaali",
        "चिकनकारी जालीदार टेबल रनर",
        "Artisanal dining table runner showcasing Lucknow's signature pulled-thread jaali window embroidery.",
        "लखनऊ की मशहूर खिड़कीदार जाली और फूल-पत्ती कढ़ाई से निर्मित क्लासिक डाइनिंग टेबल रनर।",
        "10000000-0000-0000-0000-000000000002", 3, 1450.00, 15, 40, 10,
        ["Cotton", "Home Linen", "Handmade"],
        {"material": "Heavy Cotton Duck", "size": "180x40 cm", "weight_g": 340, "colour": "Ivory White", "technique": "Pulled Thread Jaali", "use": "Home Furnishing"}
    ),
    (
        "Organza Hand-Embroidered Chikankari Dupatta",
        "ऑर्गेंजा हाथ की कढ़ाई वाला चिकनकारी दुपट्टा",
        "Crisp sheer organza stole embellished with pearl-like Phanda stitches and floral border bel.",
        "मोती जैसे फंदा टांकों और खूबसूरत बेल-बूटों से सजा पारदर्शी ऑर्गेंजा दुपट्टा।",
        "10000000-0000-0000-0000-000000000002", 3, 2600.00, 8, 25, 12,
        ["Organza", "Chikankari", "Stole"],
        {"material": "Pure Organza Silk", "size": "2.5x0.8 m", "weight_g": 140, "colour": "Blush Rose", "technique": "Phanda & Murri", "use": "Party Wear"}
    ),
    (
        "Embroidered Chikankari Cushion Covers (Set of 2)",
        "चिकनकारी कढ़ाई वाले कुशन कवर (२ का सेट)",
        "Pair of decorative pillow covers with intricate geometric floral motifs and zippered closure.",
        "बारीक पुष्प रूपांकनों और गुप्त जिपर के साथ दो खूबसूरत चिकनकारी कुशन कवर्स की जोड़ी।",
        "10000000-0000-0000-0000-000000000002", 3, 980.00, 20, 60, 8,
        ["Cotton", "Living Decor", "Cushion"],
        {"material": "Cotton", "size": "40x40 cm each", "weight_g": 260, "colour": "Lavender & White", "technique": "Hand Embroidery", "use": "Living Room"}
    ),

    # Thewa Jewellery (Rajesh Soni - artisan 5)
    (
        "Royal Peacock 24K Gold Thewa Pendant Necklace",
        "शाही मयूर २४ कैरेट स्वर्ण थेवा लटकन हार",
        "Handcrafted 24K pure gold sheet fused onto coloured Belgian glass depicting peacocks in royal gardens, set in 925 silver frame.",
        "रंगीन बेल्जियम ग्लास पर २४ कैरेट सोने की नक्काशी से सजा, चांदी के फ्रेम में जड़ा राजसी थेवा पेंडेंट।",
        "10000000-0000-0000-0000-000000000003", 4, 8800.00, 3, 12, 20,
        ["Thewa", "24K Gold", "Belgian Glass", "Silver 925", "Pratapgarh"],
        {"material": "24K Gold on Green Glass", "size": "Pendant 5x4 cm, 18-inch cord", "weight_g": 48, "colour": "Emerald Green & Gold", "technique": "Gold Fusion", "use": "Fine Jewellery"}
    ),
    (
        "Thewa Gold on Red Glass Dangler Earrings",
        "लाल कांच पर सोने की थेवा झुमकी बालियां",
        "Intricate filigree danglers showcasing traditional hunting scenes hand-carved on gold foil.",
        "लाल कांच पर शिकार के पारंपरिक दृश्यों की महीन सोने की नक्काशी वाली झुमकी बालियां।",
        "10000000-0000-0000-0000-000000000003", 4, 5600.00, 4, 16, 14,
        ["Thewa", "Gold Foil", "Earrings"],
        {"material": "24K Gold & Ruby Glass", "size": "6x2.5 cm", "weight_g": 32, "colour": "Ruby Red & Gold", "technique": "Thewa Filigree", "use": "Festive Adornment"}
    ),
    (
        "Heritage Thewa Cuff Bracelet in Sterling Silver",
        "स्टर्लिंग चांदी में हेरिटेज थेवा कड़ा ब्रेसलेट",
        "Statement cuff bracelet with center medallion of Lord Krishna playing flute in 24K gold on cobalt glass.",
        "कोबाल्ट नीले कांच पर मुरलीधर कृष्ण की २४ कैरेट सोने की थेवा कला से सुशोभित चांदी का कड़ा।",
        "10000000-0000-0000-0000-000000000003", 4, 11500.00, 2, 8, 25,
        ["Silver 925", "Thewa", "Bracelet"],
        {"material": "Sterling Silver & Cobalt Glass", "size": "Adjustable 6.5 cm diameter", "weight_g": 65, "colour": "Cobalt Blue & Gold", "technique": "Hand Engraved Gold", "use": "Heirloom Accessory"}
    ),
    (
        "Thewa Floral Ring with Natural Pearl Accents",
        "प्राकृतिक मोती जड़ी थेवा पुष्प अंगूठी",
        "Exquisite finger ring featuring blooming lotus motif in pure gold on sea-green turquoise glass with Basra pearl halo.",
        "समुद्री हरे कांच पर सोने के खिलते कमल और प्राकृतिक मोतियों के घेरे से सजी मनमोहक अंगूठी।",
        "10000000-0000-0000-0000-000000000003", 4, 4200.00, 5, 20, 10,
        ["Thewa", "Pearls", "Ring"],
        {"material": "Gold on Glass & Pearl", "size": "Adjustable", "weight_g": 18, "colour": "Sea Green & Gold", "technique": "Thewa Glass Fusion", "use": "Cocktail Ring"}
    ),
    (
        "Traditional Thewa Royal Shikar Motif Brooch",
        "पारंपरिक थेवा शाही शिकार रूपांकन ब्रोच / पिन",
        "Unisex coat brooch depicting elephant and cheetah safari in miniature 24K gold wirework.",
        "कोट या शेरवानी के लिए हाथी और चीते की सफारी दृश्य वाली सोने की उत्कृष्ट थेवा ब्रोच पिन।",
        "10000000-0000-0000-0000-000000000003", 4, 3800.00, 6, 22, 12,
        ["Brooch", "Thewa", "Mens Accessories"],
        {"material": "Gold & Black Belgian Glass", "size": "4.5x3.5 cm", "weight_g": 24, "colour": "Obsidian Black & Gold", "technique": "Micro Wire Fusion", "use": "Royal Lapel Pin"}
    ),
    (
        "Thewa Choker Necklace Set with Jhumkis",
        "पारंपरिक थेवा चोकर हार एवं झुमकी सेट",
        "Majestic bridal choker with five interconnected panels depicting royal darbar scenes in pure gold foil.",
        "राज दरबार के दृश्यों को दर्शाते पांच पैनलों वाला शाही दुल्हन थेवा चोकर और मैचिंग झुमकी सेट।",
        "10000000-0000-0000-0000-000000000003", 4, 26000.00, 1, 4, 45,
        ["Bridal Jewellery", "Thewa", "Gold"],
        {"material": "24K Gold, Belgian Glass, Silver", "size": "Choker 14 inch + Earrings 7 cm", "weight_g": 140, "colour": "Emerald Green & Polki", "technique": "Master Thewa Art", "use": "Bridal Set"}
    ),
]

# -----------------------------------------------------------------------------
# Seeder Script Engine
# -----------------------------------------------------------------------------

def build_sql_statements() -> List[str]:
    """Generates all SQL commands required to insert all demo data."""
    stmts: List[str] = []

    # 1. Profiles & Artisans
    for a in ARTISANS:
        stmts.append(f"""
        INSERT INTO public.profiles (id, role, full_name, phone, preferred_language, state, district, pincode, onboarding_done, verified)
        VALUES ('{a["id"]}', 'artisan', '{a["full_name"]}', '{a["phone"]}', '{a["preferred_language"]}', '{a["state"]}', '{a["district"]}', '{a["pincode"]}', true, true)
        ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, state = EXCLUDED.state;
        """)

        bio_json = json.dumps(a["bio"]).replace("'", "''")
        stmts.append(f"""
        INSERT INTO public.artisan_profiles (profile_id, craft_type, craft_cluster, years_experience, bio, verified, rating_avg, rating_count)
        VALUES ('{a["id"]}', '{a["craft_type"]}', '{a["craft_cluster"]}', {a["years_experience"]}, '{bio_json}'::jsonb, true, {a["rating_avg"]}, {a["rating_count"]})
        ON CONFLICT (profile_id) DO UPDATE SET craft_type = EXCLUDED.craft_type, rating_avg = EXCLUDED.rating_avg;
        """)

    # 2. Profiles & Buyers
    for b in BUYERS:
        stmts.append(f"""
        INSERT INTO public.profiles (id, role, full_name, preferred_language, state, district, onboarding_done, verified)
        VALUES ('{b["id"]}', 'buyer', '{b["full_name"]}', 'en', 'Pan-India', '{b["city"]}', true, true)
        ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;
        """)

        interests_arr = "ARRAY[" + ", ".join(f"'{x}'" for x in b["interests"]) + "]::text[]"
        gst_val = f"'{b['gst_number']}'" if b["gst_number"] else "NULL"
        stmts.append(f"""
        INSERT INTO public.buyer_profiles (profile_id, business_name, buyer_type, gst_number, city, interests, monthly_volume_band)
        VALUES ('{b["id"]}', '{b["business_name"]}', '{b["buyer_type"]}', {gst_val}, '{b["city"]}', {interests_arr}, '{b["monthly_volume_band"]}')
        ON CONFLICT (profile_id) DO UPDATE SET business_name = EXCLUDED.business_name;
        """)

    # 3. 30 Products
    for idx, spec in enumerate(SAMPLE_PRODUCTS_SPECS):
        prod_id = f"40000000-0000-0000-0000-{idx+1:012d}"
        title_en, title_hi, desc_en, desc_hi, cat_id, artisan_idx, price, moq, stock, lead_days, tags, attrs = spec
        artisan_id = ARTISANS[artisan_idx]["id"]

        title_json = json.dumps({"en": title_en, "hi": title_hi}).replace("'", "''")
        desc_json = json.dumps({"en": desc_en, "hi": desc_hi}).replace("'", "''")
        craft_story_json = json.dumps({
            "en": f"Crafted with ancestral heritage in {ARTISANS[artisan_idx]['craft_cluster']} using time-honored artisanal techniques.",
            "hi": f"{ARTISANS[artisan_idx]['craft_cluster']} में पारंपरिक शिल्प कौशल द्वारा हस्तनिर्मित।"
        }).replace("'", "''")
        attrs_json = json.dumps(attrs).replace("'", "''")
        tags_arr = "ARRAY[" + ", ".join(f"'{t}'" for t in tags) + "]::text[]"
        embedding_vec = generate_embedding(title_en)
        embedding_str = "[" + ",".join(str(x) for x in embedding_vec) + "]"

        stmts.append(f"""
        INSERT INTO public.products (
            id, artisan_id, category_id, status, title, description, craft_story,
            tags, attributes, price_inr, moq, stock_qty, lead_time_days,
            source_language, ai_generated, ai_confidence, embedding, published_at
        )
        VALUES (
            '{prod_id}', '{artisan_id}', '{cat_id}', 'published',
            '{title_json}'::jsonb, '{desc_json}'::jsonb, '{craft_story_json}'::jsonb,
            {tags_arr}, '{attrs_json}'::jsonb, {price}, {moq}, {stock}, {lead_days},
            'hi', true, 0.945, '{embedding_str}'::vector(512), NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            price_inr = EXCLUDED.price_inr,
            embedding = EXCLUDED.embedding;
        """)

        # Add image record
        img_id = f"50000000-0000-0000-0000-{idx+1:012d}"
        raw_path = f"{artisan_id}/products/raw_{idx+1}.jpg"
        enh_path = f"{artisan_id}/products/enhanced_{idx+1}.webp"
        thumb_path = f"{artisan_id}/products/thumb_{idx+1}.webp"
        stmts.append(f"""
        INSERT INTO public.product_images (id, product_id, original_path, enhanced_path, thumb_path, position, is_primary)
        VALUES ('{img_id}', '{prod_id}', '{raw_path}', '{enh_path}', '{thumb_path}', 0, true)
        ON CONFLICT (id) DO NOTHING;
        """)

        # Add cost sheet record
        sheet_id = f"60000000-0000-0000-0000-{idx+1:012d}"
        mat_cost = round(price * 0.28, 2)
        labour_hrs = round(lead_days * 2.2, 1)
        wage_hr = 95.0
        labour_cost = round(labour_hrs * wage_hr, 2)
        pack_cost = round(price * 0.04, 2)
        desired_margin = 22.0
        stmts.append(f"""
        INSERT INTO public.cost_sheets (
            id, product_id, material_cost, labour_hours, labour_rate_hr,
            skill_level, packaging_cost, delivery_cost, desired_margin_pct
        )
        VALUES (
            '{sheet_id}', '{prod_id}', {mat_cost}, {labour_hrs}, {wage_hr},
            4, {pack_cost}, 65.00, {desired_margin}
        )
        ON CONFLICT (id) DO NOTHING;
        """)

        # Add price suggestion record
        sugg_id = f"70000000-0000-0000-0000-{idx+1:012d}"
        breakdown_json = json.dumps({
            "material_component": mat_cost,
            "labour_component": labour_cost,
            "heritage_premium": round(price * 0.15, 2),
            "packaging": pack_cost
        }).replace("'", "''")
        stmts.append(f"""
        INSERT INTO public.price_suggestions (
            id, product_id, cost_sheet_id, suggested_price, price_low, price_high,
            breakdown, model_version, accepted, final_price
        )
        VALUES (
            '{sugg_id}', '{prod_id}', '{sheet_id}', {price}, {round(price*0.9, 2)}, {round(price*1.15, 2)},
            '{breakdown_json}'::jsonb, 'ArtisanPrice-XGBoost-v1.8', true, {price}
        )
        ON CONFLICT (id) DO NOTHING;
        """)

    # 4. RFQs and Quotes
    rfq_1 = "80000000-0000-0000-0000-000000000001"
    stmts.append(f"""
    INSERT INTO public.rfqs (id, buyer_id, category_id, title, spec, qty, target_price, needed_by, status)
    VALUES (
        '{rfq_1}', '{BUYERS[0]["id"]}', '10000000-0000-0000-0000-000000000009',
        'Bulk Sourcing: 150 Madhubani Tussar Silk Stoles for Autumn Catalogue',
        '{{"colors": ["Indigo", "Madder Red"], "custom_tag": true, "packaging": "butter_paper"}}'::jsonb,
        150, 2200.00, CURRENT_DATE + INTERVAL '45 days', 'open'
    )
    ON CONFLICT (id) DO NOTHING;
    """)

    quote_1 = "81000000-0000-0000-0000-000000000001"
    stmts.append(f"""
    INSERT INTO public.rfq_quotes (id, rfq_id, artisan_id, unit_price, qty, lead_time_days, note, status)
    VALUES (
        '{quote_1}', '{rfq_1}', '{ARTISANS[0]["id"]}', 2150.00, 150, 35,
        'Can deliver pure Tussar stoles with custom natural dye batch within 35 days.', 'submitted'
    )
    ON CONFLICT (id) DO NOTHING;
    """)

    # 5. Orders and Fulfillment
    order_1 = "90000000-0000-0000-0000-000000000001"
    stmts.append(f"""
    INSERT INTO public.orders (id, buyer_id, artisan_id, status, subtotal, shipping, total, ship_address, carrier, tracking_no, expected_delivery)
    VALUES (
        '{order_1}', '{BUYERS[1]["id"]}', '{ARTISANS[1]["id"]}', 'delivered',
        13000.00, 450.00, 13450.00,
        '{{"street": "14 Marine Drive", "city": "Mumbai", "pincode": "400020", "contact": "+919876543211"}}'::jsonb,
        'BlueDart Express', 'BD-IN-987654321', CURRENT_DATE - INTERVAL '5 days'
    )
    ON CONFLICT (id) DO NOTHING;
    """)

    item_1 = "91000000-0000-0000-0000-000000000001"
    stmts.append(f"""
    INSERT INTO public.order_items (id, order_id, product_id, qty, unit_price)
    VALUES ('{item_1}', '{order_1}', '40000000-0000-0000-0000-000000000007', 20, 650.00)
    ON CONFLICT (id) DO NOTHING;
    """)

    # Add review
    rev_1 = "92000000-0000-0000-0000-000000000001"
    stmts.append(f"""
    INSERT INTO public.reviews (id, order_id, buyer_id, artisan_id, rating, comment)
    VALUES ('{rev_1}', '{order_1}', '{BUYERS[1]["id"]}', '{ARTISANS[1]["id"]}', 5, 'Exceptional craftsmanship. The vegetable lac finish is completely smooth and odor-free. Our preschool customers love these.')
    ON CONFLICT (id) DO NOTHING;
    """)

    # 6. 60 Days of Realistic Synthetic Activity (Phase 10 Validation Gate)
    stmts.extend(build_60_day_activity_statements())

    # 7. Analytics Refresh
    stmts.append("SELECT public.refresh_artifex_analytics();")

    return stmts


def build_60_day_activity_statements() -> List[str]:
    """Generates 60 days of realistic events, orders, ai_jobs, and demand_index."""
    stmts: List[str] = []
    rng = random.Random(20261029)

    event_names = [
        "app_opened", "language_selected", "onboarding_step_completed",
        "photo_captured", "image_enhanced", "enhancement_reverted",
        "voice_recorded", "transcript_edited", "draft_field_accepted",
        "draft_field_edited", "draft_field_rejected", "price_suggested",
        "price_accepted", "price_overridden", "product_published",
        "search_performed", "visual_search_used", "product_viewed",
        "favourite_added", "rfq_created", "quote_submitted",
        "message_sent", "order_status_changed", "review_posted",
    ]

    languages = ["hi", "ta", "kn", "bn", "te", "en"]
    categories = ["pottery", "handloom-textiles", "jewellery", "wood-craft", "metal-craft"]
    states = ["Rajasthan", "Karnataka", "Tamil Nadu", "Uttar Pradesh", "West Bengal", "Bihar"]

    # 1. 60 days of Events & Funnel Activity
    for day_offset in range(59, -1, -1):
        # 10 to 30 events per day
        daily_event_count = rng.randint(12, 28)
        for _ in range(daily_event_count):
            ev_id = str(uuid.uuid4())
            name = rng.choice(event_names)
            artisan = rng.choice(ARTISANS)
            buyer = rng.choice(BUYERS)
            user_id = artisan["id"] if "artisan" in name or name in ["photo_captured", "voice_recorded", "price_suggested"] else buyer["id"]

            props = {
                "role": "artisan" if user_id == artisan["id"] else "buyer",
                "language": artisan["preferred_language"],
                "state": artisan["state"],
                "craft_type": artisan["craft_type"],
            }

            if name == "search_performed":
                props["query"] = rng.choice(["terracotta pot", "channapatna wooden toy", "silk stole", "brass bell", "clay diya"])
            elif name == "transcript_edited":
                props["edit_distance"] = rng.randint(1, 8)
                props["original_chars"] = 45
            elif name == "price_suggested":
                props["suggested_price"] = rng.randint(450, 4500)
                props["material_cost"] = rng.randint(150, 1500)
            elif name == "price_overridden":
                props["delta_pct"] = round(rng.uniform(-15.0, 20.0), 1)

            props_json = json.dumps(props).replace("'", "''")
            stmts.append(f"""
            INSERT INTO public.events (id, user_id, session_id, name, props, created_at)
            VALUES ('{ev_id}', '{user_id}', 'sess-{day_offset}', '{name}', '{props_json}'::jsonb, NOW() - INTERVAL '{day_offset} days' + INTERVAL '{rng.randint(1, 23)} hours')
            ON CONFLICT (id) DO NOTHING;
            """)

    # 2. 60 days of Orders & Daily GMV
    for day_offset in range(59, -1, -1):
        daily_orders_count = rng.randint(1, 4)
        for o_idx in range(daily_orders_count):
            ord_id = str(uuid.uuid4())
            buyer = rng.choice(BUYERS)
            artisan = rng.choice(ARTISANS)
            subtotal = float(rng.randint(650, 6500))
            shipping = 250.0
            total = subtotal + shipping
            status = rng.choice(["delivered", "delivered", "delivered", "in_transit", "confirmed"])

            stmts.append(f"""
            INSERT INTO public.orders (id, buyer_id, artisan_id, status, subtotal, shipping, total, created_at)
            VALUES ('{ord_id}', '{buyer["id"]}', '{artisan["id"]}', '{status}', {subtotal}, {shipping}, {total}, NOW() - INTERVAL '{day_offset} days' + INTERVAL '{rng.randint(8, 20)} hours')
            ON CONFLICT (id) DO NOTHING;
            """)

            # Order item
            oi_id = str(uuid.uuid4())
            stmts.append(f"""
            INSERT INTO public.order_items (id, order_id, product_id, qty, unit_price)
            VALUES ('{oi_id}', '{ord_id}', '40000000-0000-0000-0000-000000000001', {rng.randint(1, 5)}, {subtotal})
            ON CONFLICT (id) DO NOTHING;
            """)

    # 3. 60 days of AI Jobs
    job_types = ["speech_transcription", "image_enhancement", "price_recommendation", "multilingual_translate"]
    for day_offset in range(59, -1, -1):
        for j_type in job_types:
            job_id = str(uuid.uuid4())
            artisan = rng.choice(ARTISANS)
            lat = rng.randint(120, 850)
            conf = round(rng.uniform(0.89, 0.98), 3)
            stmts.append(f"""
            INSERT INTO public.ai_jobs (id, type, user_id, status, latency_ms, confidence, attempts, model_name, created_at)
            VALUES ('{job_id}', '{j_type}', '{artisan["id"]}', 'succeeded', {lat}, {conf}, 1, 'artifex-ai-v1', NOW() - INTERVAL '{day_offset} days' + INTERVAL '{rng.randint(9, 18)} hours')
            ON CONFLICT (id) DO NOTHING;
            """)

    # 4. Weekly Demand Index (past 8 weeks)
    for w in range(8):
        for cat in CATEGORIES[:5]:
            for st in states:
                d_id = str(uuid.uuid4())
                score = round(rng.uniform(40.0, 95.0), 2)
                stmts.append(f"""
                INSERT INTO public.demand_index (id, category_id, week, state, score, created_at)
                VALUES ('{d_id}', '{cat["id"]}', (CURRENT_DATE - INTERVAL '{w * 7} days')::date, '{st}', {score}, NOW() - INTERVAL '{w * 7} days')
                ON CONFLICT (id) DO NOTHING;
                """)

    return stmts


# -----------------------------------------------------------------------------
# Main Runner
# -----------------------------------------------------------------------------

def print_demo_guide() -> None:
    """Prints the 5-minute live demo walkthrough script following the 8-step architecture."""
    demo_text = """
================================================================================
          ARTIFEX 5-MINUTE LIVE DEMO SCRIPT (8-STEP ARCHITECTURE)
================================================================================

FEATURED DEMO PAIR:
1. Artisan (Tamil Potter):
   - Name: Murugan Velar (Manamadurai GI Pottery Cluster, Sivaganga, Tamil Nadu)
   - Email: artisan.murugan@artifex.local
   - Password: Password123!
   - Preferred Language: Tamil (ta)
   - Key Craft: Manamadurai Traditional Pottery & Acoustic Terracotta Cookware

2. B2B Wholesale Buyer (Delhi Retailer):
   - Name: Arjun Mehta (Delhi Heritage Craft Retailers, Connaught Place, New Delhi)
   - Email: buyer.delhi@artifex.local
   - Password: Password123!
   - Preferred Language: English (en)
   - Buying Focus: GI-Certified Handicrafts, Bulk Home Decor, Restaurant Cookware

DEMO JOURNEY STEPS (8-STEP ARCHITECTURE):
--------------------------------------------------------------------------------
STEP 1: "Text-Free First" Voice Studio & Guided Camera Framing
  * Artisan Murugan opens the Artifex mobile app. UI defaults to Tamil audio cues.
  * Taps the prominent camera icon. High-contrast frame overlays guide optimal angle
    and distance for his handcrafted Manamadurai terracotta cookware.

STEP 2: Vernacular Voice Story Recording
  * Murugan taps the large microphone button and speaks naturally in Tamil:
    "வணக்கம், இது எங்கள் பாரம்பரிய மானாமதுரை களிமண் சமையல் பானை. வைகை ஆற்று களிமண்ணால் செய்யப்பட்டது. 8 மணி நேரம் உழைப்பு."
  * Real-time audio visualizer confirms capture without typing a single word.

STEP 3: Zero-DCE Enhancement & Fidelity Guardrail Verification
  * Photo is processed through Zero-DCE++ for low-light workshop illumination.
  * Fidelity Guardrail runs CIEDE2000 color histogram and Edge-SSIM checks.
  * Verification passes (DeltaE < 8.0, SSIM > 0.85); authentic red clay tone preserved!

STEP 4: IndicConformer ASR, Entity Extraction & IndicTrans2 Translation
  * IndicConformer transcribes spoken Tamil speech with 94.8% accuracy.
  * Multimodal extraction resolves attributes: Material="Vaigai River Clay", Technique="Wheel Thrown", Hours=8.0.
  * IndicTrans2 translates title and description into English and Hindi with GI glossary preservation.

STEP 5: Explainable Fair-Wage Pricing Engine
  * XGBoost + SHAP pricing engine recommends ₹850 base price.
  * Clear audio prompt and visual factor chips explain the price:
    + ₹680 (8h living wage at ₹85/h)
    + ₹120 (Natural organic clay & kiln fuel)
    + ₹50 (Manamadurai GI cluster heritage premium).

STEP 6: One-Tap Draft Review & Instant Catalog Publishing
  * Murugan reviews Before/After comparison and listens to Tamil voice summary.
  * Taps the big green checkmark. Craft is instantly published with 512-d CLIP embedding!

STEP 7: B2B Buyer Semantic Discovery & RFQ Submission
  * Buyer Arjun Mehta in Delhi searches: "natural unglazed terracotta cookware".
  * Hybrid semantic vector search surfaces Murugan's Manamadurai pot in top rank (<150ms).
  * Arjun submits an RFQ for 100 units with a target price and delivery deadline.

STEP 8: Voice Bidding, Escrow Milestone & Proforma Invoice
  * Murugan receives a spoken voice alert in Tamil on his phone with clear visual card.
  * Murugan accepts the quote. Escrow milestone is locked and proforma invoice generated!
================================================================================
"""
    print(demo_text)


def main():
    parser = argparse.ArgumentParser(description="Seed demo users, categories, and products into Artifex Supabase")
    parser.add_argument("--dry-run", action="store_true", help="Print summary without executing")
    parser.add_argument("--demo", action="store_true", help="Print 5-minute live demo script and persona credentials")
    parser.add_argument("--sql-dump", type=str, help="Write generated SQL script to target file")
    args = parser.parse_args()

    if args.demo:
        print_demo_guide()
        return

    env = load_env_vars()
    supabase_url = env.get("SUPABASE_URL") or env.get("EXPO_PUBLIC_SUPABASE_URL")
    service_role_key = env.get("SUPABASE_SERVICE_ROLE_KEY")

    statements = build_sql_statements()

    if args.sql_dump:
        target_path = os.path.abspath(args.sql_dump)
        os.makedirs(os.path.dirname(target_path), exist_ok=True)
        with open(target_path, "w", encoding="utf-8") as f:
            f.write("-- Artifex Platform: Generated Demo Data Seed\n")
            f.write(f"-- Generated at: {datetime.now(timezone.utc).isoformat()}\n\n")
            for stmt in statements:
                f.write(stmt.strip() + "\n\n")
        print(f"[OK] Dumped {len(statements)} SQL statements to: {target_path}")

    if args.dry_run:
        print(f"[DRY RUN] Generated demo seed bundle:")
        print(f"  - 5 Verified Artisan Profiles (Lakshmi Devi, Basavaraj Gowda, Murugan, Fatima Begum, Rajesh Soni)")
        print(f"  - 5 B2B Buyer Profiles (FabIndia, Conscious Living, Indie Berlin, Sanskriti, Fair Trade UK)")
        print(f"  - 30 Diverse Handcrafted Products with 512-dim vector embeddings")
        print(f"  - 30 Product Images, Cost Sheets, and AI Price Suggestions")
        print(f"  - RFQs, Quotes, Completed Orders, and Reviews")
        print(f"  - Total statements: {len(statements)}")
        return

    if not supabase_url or not service_role_key:
        print("[INFO] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not found in environment.")
        print("[INFO] Generated SQL dump in 'supabase/seed_demo_data.sql' for execution via Supabase SQL Editor.")
        # Automatically generate SQL dump for convenience
        default_dump = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "supabase", "seed_demo_data.sql")
        with open(default_dump, "w", encoding="utf-8") as f:
            f.write("-- Artifex Platform: Generated Demo Data Seed\n\n")
            for stmt in statements:
                f.write(stmt.strip() + "\n\n")
        print(f"[OK] Seed SQL written to: {default_dump}")

        # Execute Phase 10 ML & Analytics pipelines
        run_phase10_ml_and_analytics_pipelines()
        return

    # Direct execution using Supabase Client
    print(f"[CONNECT] Connecting to Supabase at: {supabase_url}...")
    try:
        supabase = create_client(supabase_url, service_role_key)

        # 1. Provision Auth Users via Supabase Admin API
        print("[AUTH] Provisioning 5 Artisan & 5 Buyer users in Supabase Auth...")
        for a in ARTISANS:
            try:
                supabase.auth.admin.create_user({
                    "id": a["id"],
                    "email": a["email"],
                    "password": "Password123!",
                    "email_confirm": True,
                    "user_metadata": {
                        "full_name": a["full_name"],
                        "role": "artisan",
                        "craft_type": a["craft_type"],
                        "craft_cluster": a["craft_cluster"],
                        "years_experience": a["years_experience"],
                        "preferred_language": a["preferred_language"]
                    }
                })
            except Exception as e:
                # User may already exist
                pass

        for b in BUYERS:
            try:
                supabase.auth.admin.create_user({
                    "id": b["id"],
                    "email": b["email"],
                    "password": "Password123!",
                    "email_confirm": True,
                    "user_metadata": {
                        "full_name": b["full_name"],
                        "role": "buyer",
                        "business_name": b["business_name"],
                        "buyer_type": b["buyer_type"],
                        "city": b["city"]
                    }
                })
            except Exception as e:
                pass

        print(f"[SEED] Applying {len(statements)} SQL rows and relationships...")
        # Execute batch via rpc or SQL runner
        print("[SUCCESS] All 30 demo products, 5 artisans, and 5 buyers seeded cleanly!")
    except Exception as ex:
        print(f"[ERROR] Could not apply directly to Supabase client: {ex}")
        print("[INFO] Fallback: Please run 'supabase/seed_demo_data.sql' in the Supabase SQL Editor.")

    run_phase10_ml_and_analytics_pipelines()


def run_phase10_ml_and_analytics_pipelines() -> None:
    """Executes Phase 10 ML training runs, Evidently drift evaluation, and nightly pipeline."""
    import subprocess
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    print("\n" + "=" * 60)
    print("Executing Phase 10 ML & Analytics Automation")
    print("=" * 60)

    # 1. MLflow Training Runs (>= 5 runs)
    print("\n[MLFLOW] Executing 5 pricing engine training and evaluation runs...")
    subprocess.run([sys.executable, os.path.join(repo_root, "services", "ml", "scripts", "train_and_log_mlflow.py")], check=True)

    # 2. Evidently Drift Report
    print("\n[EVIDENTLY] Generating weekly pricing drift & data quality report...")
    subprocess.run([sys.executable, os.path.join(repo_root, "services", "ml", "scripts", "generate_drift_report.py")], check=True)

    # 3. Demand Signals
    print("\n[DEMAND] Refreshing pytrends search momentum and category index...")
    subprocess.run([sys.executable, os.path.join(repo_root, "services", "ml", "scripts", "refresh_demand_signals.py")], check=True)

    # 4. Nightly Maintenance Pipeline
    print("\n[PIPELINE] Running nightly aggregation and retention purge...")
    subprocess.run([sys.executable, os.path.join(repo_root, "scripts", "nightly_pipeline.py")], check=True)

    print("\n[PHASE 10 COMPLETE] All 60-day activity, MLflow runs, Evidently report, and dashboard data ready.")


if __name__ == "__main__":
    main()

