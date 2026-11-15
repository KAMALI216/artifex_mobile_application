export interface LanguageDefinition {
  code: string;
  name: string; // Native script
  englishName: string;
  spokenPrompt: string; // Spoken greeting for language picker
}

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  { code: 'hi', name: 'हिन्दी', englishName: 'Hindi', spokenPrompt: 'नमस्ते, आर्टिफ़ेक्स में आपका स्वागत है' },
  { code: 'en', name: 'English', englishName: 'English', spokenPrompt: 'Welcome to Artifex Craft Commerce' },
  { code: 'ta', name: 'தமிழ்', englishName: 'Tamil', spokenPrompt: 'வணக்கம், ஆர்டிஃபெக்ஸிற்கு நல்வரவு' },
  { code: 'te', name: 'తెలుగు', englishName: 'Telugu', spokenPrompt: 'నమస్కారం, ఆర్టిఫెక్స్‌కు స్వాగతం' },
  { code: 'kn', name: 'ಕನ್ನಡ', englishName: 'Kannada', spokenPrompt: 'ನಮಸ್ಕಾರ, ಆರ್ಟಿಫೆಕ್ಸ್‌ಗೆ ಸುಸ್ವಾಗತ' },
  { code: 'ml', name: 'മലയാളം', englishName: 'Malayalam', spokenPrompt: 'നമസ്കാരം, ആർട്ടിഫെക്സിലേക്ക് സ്വാਗതം' },
  { code: 'mr', name: 'मराठी', englishName: 'Marathi', spokenPrompt: 'नमस्कार, आर्टिफेक्समध्ये आपले स्वागत आहे' },
  { code: 'bn', name: 'বাংলা', englishName: 'Bengali', spokenPrompt: 'নমস্কার, আর্টিফেক্সে আপনাকে স্বাগতম' },
  { code: 'gu', name: 'ગુજરાતી', englishName: 'Gujarati', spokenPrompt: 'નમસ્તે, આર્ટિફેક્સમાં આપનું સ્વાગત છે' },
  { code: 'or', name: 'ଓଡ଼ିଆ', englishName: 'Odia', spokenPrompt: 'ନମସ୍କାର, ଆର୍ଟିଫେକ୍ସକୁ ସ୍ୱାଗତ' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', spokenPrompt: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਆਰਟੀਫੈਕਸ ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ' },
];
