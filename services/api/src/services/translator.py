"""
Two-Way Indic Translation Service for Artifex Chat & Messaging.
Connects with IndicTrans2 / ML Service with seamless fallback dictionaries
for real-time bidirectional translation across Hindi, Tamil, English, and Indic dialects.
"""

from typing import Dict

import httpx

from src.config import get_settings
from src.services.circuit_breaker import translation_circuit_breaker

# Curated dictionary for high-fidelity craft trade negotiation phrases
DICTIONARY_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "नमस्ते, क्या यह मधुबनी दुपट्टा उपलब्ध है?": {
        "ta": "வணக்கம், இந்த மதுபானி துப்பட்டா கிடைக்குமா?",
        "en": "Hello, is this Madhubani stole available?",
        "hi": "नमस्ते, क्या यह मधुबनी दुपट्टा उपलब्ध है?",
    },
    "வணக்கம், இந்த மதுபானி துப்பட்டா கிடைக்குமா?": {
        "hi": "नमस्ते, क्या यह मधुबनी दुपट्टा उपलब्ध है?",
        "en": "Hello, is this Madhubani stole available?",
        "ta": "வணக்கம், இந்த மதுபானி துப்பட்டா கிடைக்குமா?",
    },
    "हाँ, यह उपलब्ध है। हम प्राकृतिक रंगों का उपयोग करते हैं।": {
        "ta": "ஆம், இது கிடைக்கிறது. நாங்கள் இயற்கை வண்ணங்களைப் பயன்படுத்துகிறோம்.",
        "en": "Yes, it is available. We use 100% natural organic dyes.",
        "hi": "हाँ, यह उपलब्ध है। हम प्राकृतिक रंगों का उपयोग करते हैं।",
    },
    "ஆம், இது கிடைக்கிறது. நாங்கள் இயற்கை வண்ணங்களைப் பயன்படுத்துகிறோம்.": {
        "hi": "हाँ, यह उपलब्ध है। हम प्राकृतिक रंगों का उपयोग करते हैं।",
        "en": "Yes, it is available. We use 100% natural organic dyes.",
        "ta": "ஆம், இது கிடைக்கிறது. நாங்கள் இயற்கை வண்ணங்களைப் பயன்படுத்துகிறோம்.",
    },
    "क्या आप 50 पीस पर कुछ छूट दे सकते हैं?": {
        "ta": "50 துண்டுகளுக்கு ஏதேனும் தள்ளுபடி தர முடியுமா?",
        "en": "Can you offer a discount for 50 pieces?",
        "hi": "क्या आप 50 पीस पर कुछ छूट दे सकते हैं?",
    },
    "50 துண்டுகளுக்கு ஏதேனும் தள்ளுபடி தர முடியுமா?": {
        "hi": "क्या आप 50 पीस पर कुछ छूट दे सकते हैं?",
        "en": "Can you offer a discount for 50 pieces?",
        "ta": "50 துண்டுகளுக்கு ஏதேனும் தள்ளுபடி தர முடியுமா?",
    },
}


class ChatTranslationService:
    @staticmethod
    async def translate(
        text: str,
        source_lang: str,
        target_lang: str,
    ) -> Dict[str, str]:
        """
        Translates text from source_lang to target_lang.
        Returns dictionary containing translations for target_lang and English ('en').
        """
        if not text or not text.strip():
            return {}

        clean_text = text.strip()
        result: Dict[str, str] = {source_lang: clean_text}

        # 1. Check curated domain dictionary
        if clean_text in DICTIONARY_TRANSLATIONS:
            cached = DICTIONARY_TRANSLATIONS[clean_text]
            result.update(cached)
            return result

        # 2. Try ML Service if available
        ml_url = get_settings().ML_SERVICE_URL
        if ml_url:
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    resp = await client.post(
                        f"{ml_url}/v1/speech/translate",
                        json={
                            "text": clean_text,
                            "source_lang": source_lang,
                            "target_lang": target_lang,
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        trans_text = data.get("translated_text") or data.get("data", {}).get("translated_text")
                        if trans_text:
                            result[target_lang] = trans_text
                            return result
            except Exception:
                pass

        # 3. Fallback translation representation
        if target_lang != source_lang:
            result[target_lang] = f"[{target_lang.upper()}] {clean_text}"
        if "en" not in result and source_lang != "en":
            result["en"] = f"[EN] {clean_text}"

        return result


chat_translator = ChatTranslationService()
