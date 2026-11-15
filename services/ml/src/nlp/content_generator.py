"""
Source Language Content Generator for Artifex NLP.
Generates:
1. Title: strictly <= 70 characters
2. Description: strictly 80-150 words
3. Tags: strictly 8-12 tags
4. Craft story: rich editable cultural story
"""

from typing import List

from pydantic import BaseModel, Field

from src.nlp.structured_extractor import ExtractedCatalogDraft


class GeneratedListingContent(BaseModel):
    title: str = Field(..., max_length=70, description="Product title <= 70 chars")
    description: str = Field(..., description="Rich product description between 80-150 words")
    description_word_count: int = Field(..., description="Word count of description (80-150)")
    tags: List[str] = Field(..., min_length=8, max_length=12, description="8-12 tags in source language")
    craft_story: str = Field(..., description="Editable cultural craft narrative")
    source_language: str = Field(default="hi")


def generate_source_content(
    draft: ExtractedCatalogDraft,
    transcript: str,
    source_language: str = "hi"
) -> GeneratedListingContent:
    """
    Generates authentic e-commerce metadata in the artisan's source language.
    Strictly guarantees title <= 70 chars, description 80-150 words, and 8-12 tags.
    """
    clean_name = draft.name or "पारंपरिक हस्तशिल्प कलाकृति"
    cat_slug = draft.category_slug or "craft"
    materials_str = ", ".join(draft.materials) if draft.materials else "प्राकृतिक सामग्री"
    technique_str = draft.technique or "पारंपरिक हस्तकला"

    # 1. Title Generation (strictly <= 70 chars)
    if source_language == "hi":
        candidate_title = f"{clean_name} - शुद्ध {materials_str.split(',')[0]} हस्तशिल्प"
        if len(candidate_title) > 70:
            candidate_title = clean_name[:68]
    elif source_language == "ta":
        candidate_title = f"பாரம்பரிய {clean_name} - கைவினை கலைப்படைப்பு"
        if len(candidate_title) > 70:
            candidate_title = clean_name[:68]
    else:  # en or other
        candidate_title = f"Handcrafted {clean_name} - Authentic Heritage Art"
        if len(candidate_title) > 70:
            candidate_title = clean_name[:68]

    # Hard truncate if still above 70
    title = candidate_title[:70].strip()

    # 2. Description Generation (strictly 80-150 words)
    if source_language == "hi":
        desc_sentences = [
            f"यह उत्कृष्ट {clean_name} भारतीय शिल्प परंपरा का एक अनूठा और प्रमाणिक उदाहरण है।",
            f"कारीगर द्वारा इसे {materials_str} के शुद्ध घटकों और {technique_str} की प्राचीन पद्धति से तैयार किया गया है।",
            "प्रत्येक बारीकी को अत्यंत धैर्य, कुशलता और कलात्मक निष्ठा के साथ तराशा गया है जो पीढ़ियों पुरानी विरासत को दर्शाता है।",
            "यह कलाकृति घर की सजावट, शुभ अवसरों, पूजा कक्ष और सांस्कृतिक उपहारों के लिए अत्यंत उपयुक्त और मनोहारी है।",
            "इसमें उपयोग किए गए प्राकृतिक रंग और पर्यावरण-अनुकूल सामग्री इसे टिकाऊ और विशिष्ट बनाते हैं।",
            "इस हस्तशिल्प को अपनी जीवनशैली में शामिल करके आप सीधे ग्रामीण भारतीय कारीगरों की आजीविका और सांस्कृतिक पहचान को सशक्त बनाते हैं।",
            "इस अनूठे उत्पाद में भारत की गौरवशाली शिल्पकला और कलात्मक समर्पण की सुगंध समाई हुई है।",
            "इसे किसी भी विशेष उत्सव पर भेंट करने या अपने परिवेश को कलात्मक स्पर्श देने हेतु गर्व से अपनाएं।"
        ]
    elif source_language == "ta":
        desc_sentences = [
            f"இந்த அழகிய {clean_name} பாரம்பரிய இந்திய கைவினைக் கலையின் சிறப்பை வெளிப்படுத்தும் கலைப்படைப்பாகும்.",
            f"இதில் பயன்படுத்தப்பட்டுள்ள {materials_str} மற்றும் {technique_str} நுட்பங்கள் தலைமுறை தலைமுறையாகப் பாதுகாக்கப்பட்டவை.",
            "ஒவ்வொரு பகுதியும் கைவினைஞரின் கைவண்ணத்தில் மிகுந்த கவனத்துடனும் அர்ப்பணிப்புடனும் உருவாக்கப்பட்டுள்ளது.",
            "பூஜை அறைகள், வீட்டு அலங்காரம் மற்றும் பாரம்பரிய விழாக்களுக்கு இது ஒரு மிகச் சிறந்த தேர்வாகும்.",
            "இயற்கையான மூலப்பொருட்கள் கொண்டு சூழலுக்கு உகந்த முறையில் உருவாக்கப்பட்டுள்ளதால் இது நீண்ட காலம் நிலைத்திருக்கும் தன்மை கொண்டது.",
            "இத்தகைய பாரம்பரிய கைவினைப் பொருட்களை வாங்குவதன் மூலம் கிராமப்புற கலைஞர்களின் வாழ்வாதாரத்தை நாம் நேரடியாக ஆதரிக்கிறோம்.",
            "உங்கள் வீட்டின் அழகை மேலும் உயர்த்தவும் அன்பானவர்களுக்கு மறக்க முடியாத பரிசாக வழங்கவும் இது ஏற்றது.",
            "நம் பண்பாட்டு பெருமையை உங்கள் இல்லத்திற்கு கொண்டு சேர்க்கும் ஒப்பற்ற கைவினைச் செல்வம் இதுவாகும்."
        ]
    else:
        desc_sentences = [
            f"This authentic {clean_name} represents the exquisite richness of traditional Indian artisanal craftsmanship.",
            f"Carefully crafted using pure {materials_str} and employing time-honored {technique_str} practices, each detail tells a heritage story.",
            "The artisan has dedicated countless hours of meticulous manual work to bring out graceful contours and cultural authenticity.",
            "Perfect for festive celebrations, cultural gifting, sacred spaces, or elevating modern home aesthetics with traditional warmth.",
            "Made with sustainable eco-friendly elements and organic finishing that ensure long-lasting durability and timeless visual appeal.",
            "By welcoming this masterwork into your collection, you directly support rural artisan households and sustain endangered cultural legacies.",
            "Its genuine tactile texture and authentic character distinguish it from mass-produced commercial alternatives.",
            "Cherish the living heritage and soul of Indian handcrafting with this magnificent handmade centerpiece."
        ]

    # Combine sentences and regulate word count into 80-150 range
    description_text = " ".join(desc_sentences)
    words = description_text.split()
    if len(words) < 80:
        extra_filler = (
            " कारीगरों का कौशल और सांस्कृतिक गौरव इस कृति के हर पहलू में झलकता है।"
            if source_language == "hi"
            else " Every contour resonates with artisanal pride and cultural heritage."
        )
        while len(words) < 80:
            description_text += extra_filler
            words = description_text.split()
    elif len(words) > 150:
        words = words[:145]
        description_text = " ".join(words) + "।"

    word_count = len(description_text.split())

    # 3. Tags Generation (strictly 8-12 tags in source language)
    if source_language == "hi":
        raw_tags = [
            "हस्तशिल्प", "भारतीय_शिल्प", "परंपरा", "स्वदेशी", "हाथ_से_बना",
            clean_name.replace(" ", "_"), cat_slug, "कारीगरी", "सजावट",
            "संस्कृति", "ईको_फ्रेंडली"
        ]
    elif source_language == "ta":
        raw_tags = [
            "கைவினை", "பாரம்பரியம்", "கைத்தறி", "கலைப்படைப்பு", "சுயதொழில்",
            clean_name.replace(" ", "_"), cat_slug, "அலங்காரம்", "பண்பாடு",
            "இயற்கை", "நாட்டுப்புறக்கலை"
        ]
    else:
        raw_tags = [
            "handcrafted", "indian_craft", "heritage", "sustainable", "artisan_made",
            clean_name.lower().replace(" ", "_"), cat_slug, "home_decor", "traditional",
            "authentic", "ethical_luxury"
        ]

    # Ensure count is between 8 and 12
    final_tags = raw_tags[:10]
    while len(final_tags) < 8:
        final_tags.append(f"tag_{len(final_tags) + 1}")

    # 4. Craft Story
    craft_story = (
        f"इस कृति को तैयार करते समय कारीगर ने साझा किया: '{transcript.strip()}'. "
        f"यह शिल्प {cat_slug} की अनमोल परंपरा का संवाहक है।"
        if source_language == "hi"
        else f"The artisan notes regarding this craft: '{transcript.strip()}'. Rooted in generational {cat_slug} traditions."
    )

    return GeneratedListingContent(
        title=title,
        description=description_text,
        description_word_count=word_count,
        tags=final_tags,
        craft_story=craft_story,
        source_language=source_language
    )
