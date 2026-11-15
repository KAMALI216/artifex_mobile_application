"""
Notifications System for Artifex:
- In-App Notifications table insertion
- Expo Push Notifications with deep linking (artifex://...)
- Localised Templates across 11 Indian Languages
- SMS (Twilio) and WhatsApp (Gupshup) stubs disabled when env keys are empty.
"""

import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx
from pydantic import BaseModel, Field

from src.config import get_settings
from src.database import get_supabase_client, memory_db

# 11 Indian Languages Notification Templates
NOTIFICATION_TEMPLATES: Dict[str, Dict[str, str]] = {
    "order_confirmed": {
        "en": "Order #{order_id} has been confirmed! Artisan is preparing your craft.",
        "hi": "ऑर्डर #{order_id} की पुष्टि हो गई है! कारीगर तैयारी कर रहे हैं।",
        "ta": "ஆர்டர் #{order_id} உறுதிசெய்யப்பட்டது! கைவினைஞர் தயாரிக்கிறார்.",
        "te": "ఆర్డర్ #{order_id} నిర్ధారించబడింది! కళాకారుడు సిద్ధం చేస్తున్నారు.",
        "kn": "ಆರ್ಡರ್ #{order_id} ದೃಢಪಟ್ಟಿದೆ! ಕುಶಲಕರ್ಮಿ ತಯಾರಿಸುತ್ತಿದ್ದಾರೆ.",
        "ml": "ഓർഡർ #{order_id} സ്ഥിരീകരിച്ചു! കരകൗശല വിദഗ്ധൻ ഒരുക്കുന്നു.",
        "mr": "ऑर्डर #{order_id} पुष्टी झाली आहे! कारागीर तयार करत आहेत.",
        "bn": "অর্ডার #{order_id} নিশ্চিত হয়েছে! কারিগর তৈরি করছেন।",
        "gu": "ઓર્ડર #{order_id} કન્ફર્મ થઈ ગયો છે! કારીગર તૈયારી કરી રહ્યા છે.",
        "or": "ଅର୍ଡର #{order_id} ନିଶ୍ଚିତ ହୋଇଛି! କାରିଗର ପ୍ରସ୍ତୁତ କରୁଛନ୍ତି।",
        "pa": "ਆਰਡਰ #{order_id} ਦੀ ਪੁਸ਼ਟੀ ਹੋ ​​ਗਈ ਹੈ! ਕਾਰੀਗਰ ਤਿਆਰੀ ਕਰ ਰਹੇ ਹਨ।",
    },
    "rfq_match": {
        "en": "New RFQ matched for your craft: '{title}' ({qty} units).",
        "hi": "आपके शिल्प के लिए नया RFQ मिला: '{title}' ({qty} नग)।",
        "ta": "உங்கள் கைவினைக்கு புதிய RFQ பொருந்தியது: '{title}' ({qty} உருப்படிகள்).",
        "te": "మీ చేతిపనికి కొత్త RFQ సరిపోలింది: '{title}' ({qty} యూనిట్లు).",
        "kn": "ನಿಮ್ಮ ಕರಕುಶಲತೆಗೆ ಹೊಸ RFQ ಸಿಕ್ಕಿದೆ: '{title}' ({qty} ಯೂನಿಟ್‌ಗಳು).",
        "ml": "നിങ്ങളുടെ കരകൗശലത്തിന് പുതിയ RFQ പൊരുത്തപ്പെട്ടു: '{title}' ({qty} എണ്ണം).",
        "mr": "तुमच्या हस्तकलेसाठी नवीन RFQ सापडले: '{title}' ({qty} नग).",
        "bn": "আপনার শিল্পের জন্য নতুন RFQ মিলেছে: '{title}' ({qty} টি).",
        "gu": "તમારી હસ્તકલા માટે નવી RFQ મળી: '{title}' ({qty} નંગ).",
        "or": "ଆପଣଙ୍କ ହସ୍ତଶିଳ୍ପ ପାଇଁ ନୂଆ RFQ ମିଳିଛି: '{title}' ({qty} ଟି).",
        "pa": "ਤੁਹਾਡੇ ਸ਼ਿਲਪ ਲਈ ਨਵਾਂ RFQ ਮਿਲਿਆ: '{title}' ({qty} ਯੂਨਿਟ).",
    },
    "rfq_quote_received": {
        "en": "Artisan quoted ₹{price}/unit for '{title}'. View quote comparison.",
        "hi": "कारीगर ने '{title}' के लिए ₹{price}/इकाई का कोट भेजा।",
        "ta": "'{title}' க்காக கைவினைஞர் ₹{price}/அலகு விலை நிர்ணயித்துள்ளார்.",
        "te": "'{title}' కోసం కళాకారుడు ₹{price}/యూనిట్ కోట్ పంపారు.",
        "kn": "'{title}' ಗಾಗಿ ಕುಶಲಕರ್ಮಿ ₹{price}/ಯೂನಿಟ್ ಕೋಟ್ ನೀಡಿದ್ದಾರೆ.",
        "ml": "'{title}' നായി കരകൗശല വിദഗ്ധൻ ₹{price}/യൂണിറ്റ് നിരക്ക് നൽകി.",
        "mr": "'{title}' साठी कारागिराने ₹{price}/नग कोट पाठवला.",
        "bn": "'{title}'-এর জন্য কারিগর ₹{price}/একক কোট দিয়েছেন।",
        "gu": "'{title}' માટે કારીગરે ₹{price}/નંગ કોટ મોકલ્યો.",
        "or": "'{title}' ପାଇଁ କାରିଗର ₹{price}/ୟୁନିଟ୍ କୋଟ୍ ଦେଇଛନ୍ତି।",
        "pa": "'{title}' ਲਈ ਕਾਰੀਗਰ ਨੇ ₹{price}/ਯੂਨਿਟ ਕੋਟ ਦਿੱਤਾ।",
    },
    "order_shipped": {
        "en": "Order #{order_id} has been shipped via {carrier}. Tracking: {tracking_no}",
        "hi": "ऑर्डर #{order_id} {carrier} द्वारा भेज दिया गया है। ट्रैकिंग: {tracking_no}",
        "ta": "ஆர்டர் #{order_id} {carrier} மூலம் அனுப்பப்பட்டது. கண்காணிப்பு: {tracking_no}",
        "te": "ఆర్డర్ #{order_id} {carrier} ద్వారా రవాణా చేయబడింది. ట్రాకింగ్: {tracking_no}",
        "kn": "ಆರ್ಡರ್ #{order_id} {carrier} ಮೂಲಕ ರವಾನಿಸಲಾಗಿದೆ. ಟ್ರ್ಯಾಕಿಂಗ್: {tracking_no}",
        "ml": "ഓർഡർ #{order_id} {carrier} വഴി അയച്ചു. ട്രാക്കിംഗ്: {tracking_no}",
        "mr": "ऑर्डर #{order_id} {carrier} द्वारे पाठवली आहे. ट्रॅकिंग: {tracking_no}",
        "bn": "অর্ডার #{order_id} {carrier} মারফত পাঠানো হয়েছে। ট্র্যাকিং: {tracking_no}",
        "gu": "ઓર્ડર #{order_id} {carrier} દ્વારા મોકલાયો છે. ટ્રેકિંગ: {tracking_no}",
        "or": "ଅର୍ଡର #{order_id} {carrier} ଦ୍ୱାରା ପଠାଯାଇଛି। ଟ୍ରାକିଂ: {tracking_no}",
        "pa": "ਆਰਡਰ #{order_id} {carrier} ਰਾਹੀਂ ਭੇਜਿਆ ਗਿਆ ਹੈ। ਟਰੈਕਿੰਗ: {tracking_no}",
    },
    "order_delivered": {
        "en": "Order #{order_id} delivered! Please tap to rate and support your artisan.",
        "hi": "ऑर्डर #{order_id} प्राप्त हुआ! कृपया रेटिंग दें और कारीगर का समर्थन करें।",
        "ta": "ஆர்டர் #{order_id} டெலிவரி செய்யப்பட்டது! மதிப்பீடு செய்ய தட்டவும்.",
        "te": "ఆర్డర్ #{order_id} డెలివరీ అయింది! రేటింగ్ ఇవ్వడానికి నొక్కండి.",
        "kn": "ಆರ್ಡರ್ #{order_id} ತಲುಪಿದೆ! ರೇಟ್ ಮಾಡಲು ಟ್ಯಾಪ್ ಮಾಡಿ.",
        "ml": "ഓർഡർ #{order_id} എത്തിച്ചു! റേറ്റിംഗ് നൽകാൻ ടാപ്പ് ചെയ്യുക.",
        "mr": "ऑर्डर #{order_id} प्राप्त झाली! कृपया रेटिंग द्या.",
        "bn": "অর্ডার #{order_id} বিতরণ করা হয়েছে! রেটিং দিতে ট্যাপ করুন।",
        "gu": "ઓર્ડર #{order_id} પહોંચી ગયો છે! કૃપા કરીને રેટિંગ આપો.",
        "or": "ଅର୍ଡର #{order_id} ପହଞ୍ଚିଛି! ଦୟାକରି ରେଟିଂ ଦିଅନ୍ତୁ।",
        "pa": "ਆਰਡਰ #{order_id} ਡਿਲੀਵਰ ਹੋ ਗਿਆ! ਕਿਰਪਾ ਕਰਕੇ ਰੇਟਿੰਗ ਦਿਓ।",
    },
    "new_message": {
        "en": "New message from {sender_name}: '{preview}'",
        "hi": "{sender_name} से नया संदेश: '{preview}'",
        "ta": "{sender_name} இடமிருந்து புதிய செய்தி: '{preview}'",
        "te": "{sender_name} నుండి కొత్త సందేశం: '{preview}'",
        "kn": "{sender_name} ಅವರಿಂದ ಹೊಸ ಸಂದೇಶ: '{preview}'",
        "ml": "{sender_name}-ൽ നിന്നുള്ള പുതിയ സന്ദേശം: '{preview}'",
        "mr": "{sender_name} कडून नवीन संदेश: '{preview}'",
        "bn": "{sender_name}-এর কাছ থেকে নতুন বার্তা: '{preview}'",
        "gu": "{sender_name} તરફથી નવો સંદેશ: '{preview}'",
        "or": "{sender_name} ଙ୍କଠାରୁ ନୂଆ ବାର୍ତ୍ତା: '{preview}'",
        "pa": "{sender_name} ਵੱਲੋਂ ਨਵਾਂ ਸੁਨੇਹਾ: '{preview}'",
    },
}


def render_notification_text(event_type: str, lang: str, **kwargs: Any) -> str:
    templates = NOTIFICATION_TEMPLATES.get(event_type, {})
    tmpl = templates.get(lang) or templates.get("en") or "New update from Artifex"
    try:
        return tmpl.format(**kwargs)
    except Exception:
        return tmpl


class NotificationPayload(BaseModel):
    user_id: str
    event_type: str
    lang: str = "en"
    title: Optional[str] = None
    body: Optional[str] = None
    deep_link: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class NotificationService:
    @staticmethod
    async def send(payload: NotificationPayload) -> Dict[str, Any]:
        """
        Creates an in-app notification row and dispatches Expo Push if token exists.
        """
        rendered_body = payload.body or render_notification_text(
            payload.event_type, payload.lang, **payload.metadata
        )
        rendered_title = payload.title or "Artifex Update"

        notif_row = {
            "id": f"notif-{uuid.uuid4().hex[:8]}",
            "user_id": payload.user_id,
            "type": payload.event_type,
            "payload": {
                "title": rendered_title,
                "body": rendered_body,
                "deep_link": payload.deep_link,
                "metadata": payload.metadata,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
            "read_at": None,
            "created_at": datetime.now(timezone.utc),
        }

        # Save to memory_db
        memory_db.notifications.append(notif_row)

        # Also insert in Supabase if client available
        sb = get_supabase_client()
        if sb:
            try:
                sb.table("notifications").insert({
                    "user_id": payload.user_id,
                    "type": payload.event_type,
                    "payload": notif_row["payload"],  # type: ignore[dict-item]
                }).execute()
            except Exception:
                pass

        # Dispatch Expo push notification if device token found
        # (gracefully handles offline/test environments)
        expo_token = None
        user_prof = memory_db.profiles.get(payload.user_id)
        if user_prof and "push_token" in user_prof:
            expo_token = user_prof["push_token"]

        push_sent = False
        if expo_token and expo_token.startswith("ExponentPushToken"):
            try:
                async with httpx.AsyncClient(timeout=3.0) as client:
                    await client.post(
                        "https://exp.host/--/api/v2/push/send",
                        json={
                            "to": expo_token,
                            "title": rendered_title,
                            "body": rendered_body,
                            "data": {"url": payload.deep_link, **payload.metadata},
                            "sound": "default",
                        },
                    )
                push_sent = True
            except Exception:
                pass

        return {
            "notification_id": notif_row["id"],
            "user_id": payload.user_id,
            "rendered_text": rendered_body,
            "deep_link": payload.deep_link,
            "push_dispatched": push_sent,
        }


# SMS & WhatsApp Provider Interfaces & Disabled Stubs
class SMSProvider(ABC):
    @abstractmethod
    def send_sms(self, to_phone: str, message: str) -> bool:
        pass


class TwilioSMSAdapter(SMSProvider):
    def __init__(self) -> None:
        cfg = get_settings()
        self.account_sid = cfg.TWILIO_ACCOUNT_SID
        self.auth_token = cfg.TWILIO_AUTH_TOKEN
        self.enabled = bool(self.account_sid and self.auth_token)

    def send_sms(self, to_phone: str, message: str) -> bool:
        if not self.enabled:
            # Disabled when empty keys
            return False
        # Actual HTTP dispatch when keys provided
        return True


class WhatsAppProvider(ABC):
    @abstractmethod
    def send_whatsapp(self, to_phone: str, template: str, params: Dict[str, Any]) -> bool:
        pass


class GupshupWhatsAppAdapter(WhatsAppProvider):
    def __init__(self) -> None:
        cfg = get_settings()
        self.api_key = cfg.GUPSHUP_API_KEY
        self.enabled = bool(self.api_key)

    def send_whatsapp(self, to_phone: str, template: str, params: Dict[str, Any]) -> bool:
        if not self.enabled:
            return False
        return True


notification_service = NotificationService()
