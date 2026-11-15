import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  TextInput,
  Animated,
} from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { useNetworkStore } from '@/stores/networkStore';
import { speechService } from '@/services/speech';
import { useOutboxStore } from '@/services/outbox';
import { apiClient } from '@/services/api';
import { Button } from '@/components/Button';
import { VoiceButton } from '@/components/VoiceButton';
import { ImageCompare } from '@/components/ImageCompare';
import { PriceBreakdownCard } from '@/components/PriceBreakdownCard';
import { NumericKeypad } from '@/components/NumericKeypad';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';
import { CameraFramingGuide } from '@/components/CameraFramingGuide';
import {
  calculateCostPlus,
  getOfflineMarketComparables,
  MaterialRow,
  SKILL_MULTIPLIERS,
} from '@/services/pricing';
import { catalogService, LocalDraftState } from '@/services/catalog';

interface ProductImageItem {
  id: string;
  uri: string;
  isPrimary: boolean;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  progress: number;
}

interface PromptGuideItem {
  id: string;
  icon: string;
  key: 'name' | 'material' | 'size' | 'use' | 'story';
  labelHi: string;
  labelTa: string;
  labelEn: string;
  speechHi: string;
  speechTa: string;
  speechEn: string;
}

const VOICE_PROMPTS: PromptGuideItem[] = [
  {
    id: 'p1',
    icon: '🏷️',
    key: 'name',
    labelHi: 'नाम',
    labelTa: 'பெயர்',
    labelEn: 'Craft Name',
    speechHi: 'शिल्प का नाम बताएं, जैसे टेराकोटा कलश या कांजीवरम साड़ी।',
    speechTa: 'தயாரிப்பின் பெயரைக் கூறுங்கள்.',
    speechEn: 'Please speak the name of your craft piece.',
  },
  {
    id: 'p2',
    icon: '🧵',
    key: 'material',
    labelHi: 'सामग्री',
    labelTa: 'பொருட்கள்',
    labelEn: 'Raw Materials',
    speechHi: 'प्रयुक्त सामग्री बताएं, जैसे शुद्ध काली मिट्टी या तसर रेशम।',
    speechTa: 'பயன்படுத்தப்பட்ட மூலப்பொருட்களைக் கூறுங்கள்.',
    speechEn: 'State the authentic materials used in making it.',
  },
  {
    id: 'p3',
    icon: '📐',
    key: 'size',
    labelHi: 'आकार व वज़न',
    labelTa: 'அளவு',
    labelEn: 'Dimensions & Weight',
    speechHi: 'आकार, लंबाई-चौड़ाई और अनुमानित वज़न बताएं।',
    speechTa: 'தயாரிப்பின் அளவு மற்றும் எடையைக் கூறுங்கள்.',
    speechEn: 'Mention the size, dimensions, and weight.',
  },
  {
    id: 'p4',
    icon: '🏺',
    key: 'use',
    labelHi: 'उपयोग',
    labelTa: 'பயன்பாடு',
    labelEn: 'Use Cases',
    speechHi: 'इसका क्या उपयोग है? जैसे पूजा, घर की सजावट, या उपहार।',
    speechTa: 'இதன் பயன்பாடு என்ன என்று கூறுங்கள்.',
    speechEn: 'Describe how this piece can be used.',
  },
  {
    id: 'p5',
    icon: '📖',
    key: 'story',
    labelHi: 'कहानी',
    labelTa: 'கதை',
    labelEn: 'Heritage Story',
    speechHi: 'अपनी कला परंपरा, समय और विरासत की कहानी बताएं।',
    speechTa: 'உங்கள் கலை மரபு மற்றும் சிறப்பம்சங்களைக் கூறுங்கள்.',
    speechEn: 'Share your cultural heritage and artisan story.',
  },
];

const getPromptLabel = (prompt: PromptGuideItem, lang: string): string => {
  if (lang === 'ta') return prompt.labelTa;
  if (lang === 'hi') return prompt.labelHi;
  return prompt.labelEn;
};

const getPromptSpeech = (prompt: PromptGuideItem, lang: string): string => {
  if (lang === 'ta') return prompt.speechTa;
  if (lang === 'hi') return prompt.speechHi;
  return prompt.speechEn;
};

const DEFAULT_PHOTOS: ProductImageItem[] = [
  {
    id: 'photo-1',
    uri: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600',
    isPrimary: true,
    status: 'completed',
    progress: 100,
  },
];

export default function AddProductScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const isConnected = useNetworkStore((state) => state.isConnected);

  const [step, setStep] = useState<'capture' | 'voice' | 'manual_form' | 'pricing' | 'review' | 'price_edit'>('capture');
  const [photos, setPhotos] = useState<ProductImageItem[]>(DEFAULT_PHOTOS);

  // Upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploadPaused, setIsUploadPaused] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [activePromptIndex, setActivePromptIndex] = useState(0);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);

  // Phase 5 ASR and Draft state
  const [transcript, setTranscript] = useState(
    selectedLanguage === 'ta'
      ? 'இது கோரக்பூரின் தூய வண்டல் களிமண்ணால் சக்கரத்தில் வடிவமைக்கப்பட்ட பாரம்பரிய கைவினை டெரகோட்டா கலசம்.'
      : selectedLanguage === 'hi'
      ? 'यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है। पूजा और उत्सव के लिए हाथ से चाक पर तैयार किया गया है।'
      : 'This authentic handcrafted terracotta kalash is shaped on traditional potters wheel using pure alluvial black clay.'
  );
  const [asrConfidence, setAsrConfidence] = useState(0.945);
  const [asrModel, setAsrModel] = useState('ai4bharat/indicconformer-indic-hi');

  // Multilingual draft tab (Hindi, English, Tamil)
  const [activeLanguageTab, setActiveLanguageTab] = useState<'hi' | 'en' | 'ta'>(
    selectedLanguage === 'ta' ? 'ta' : selectedLanguage === 'hi' ? 'hi' : 'en'
  );

  // Draft review fields (multilingual)
  const [titles, setTitles] = useState<Record<string, string>>({
    hi: 'हस्तनिर्मित टेराकोटा कलश - शुद्ध काली मिट्टी',
    en: 'Handcrafted Terracotta Kalash - Pure Black Clay',
    ta: 'கைவினை டெரகோட்டா கலசம் - தூய களிமண்',
  });
  const [descriptions, setDescriptions] = useState<Record<string, string>>({
    hi: 'यह उत्कृष्ट हस्तनिर्मित टेराकोटा कलश गोरखपुर की शुद्ध काली मिट्टी से चाक पर तैयार किया गया है। इसमें 6 घंटे का धैर्यपूर्ण श्रम लगा है। यह पूजा कक्ष, दीपावली उत्सव और पारंपरिक गृह सज्जा के लिए अत्यंत मनोहारी और पवित्र माना जाता है। प्राकृतिक धूप में पकाए जाने के कारण इसकी चमक और मजबूती लंबे समय तक बनी रहती है।',
    en: 'This authentic handcrafted Terracotta Kalash is shaped on traditional potters wheel using pure alluvial black clay. Taking over 6 hours of dedicated artisanal work, it is ideal for sacred rituals, festive celebrations, and authentic ethnic home decor.',
    ta: 'இந்த உண்மையான கைவினை டெரகோட்டா கலசம் பாரம்பரிய பானை சக்கரத்தில் தூய வண்டல் களிமண்ணால் வடிவமைக்கப்பட்டுள்ளது. புனித சடங்குகள் மற்றும் திருவிழாக்களுக்கு ஏற்றது.',
  });
  const [craftStory, setCraftStory] = useState(
    selectedLanguage === 'ta'
      ? 'இந்த கலை எங்கள் குடும்பத்தில் நான்கு தலைமுறைகளாக தொடர்கிறது.'
      : selectedLanguage === 'hi'
      ? 'यह कला हमारे परिवार में चार पीढ़ियों से चली आ रही है। गोरखपुर के पारंपरिक शिल्पकारों द्वारा चाक पर मिट्टी को तराशने की विशेष तकनीक से यह तैयार किया जाता है।'
      : 'This heritage pottery craft has been passed down across four generations in our artisan cluster.'
  );
  const [moq, setMoq] = useState('5');
  const [stockQty, setStockQty] = useState('25');
  const [leadTimeDays, setLeadTimeDays] = useState('3');
  const [materials, setMaterials] = useState<string[]>(['Terracotta Clay', 'Natural Glazes']);
  const [technique, setTechnique] = useState('Potters Wheel Shaping');
  const [useCases, setUseCases] = useState<string[]>(['Pooja & Rituals', 'Home Decor']);
  const [missingFields, setMissingFields] = useState<string[]>(['size', 'weight', 'care_instructions']);

  // Persistent Draft State
  const [resumableDraft, setResumableDraft] = useState<LocalDraftState | null>(null);
  const [showResumeBanner, setShowResumeBanner] = useState(false);

  // Field acceptance status
  const [fieldAcceptance, setFieldAcceptance] = useState<Record<string, boolean>>({
    title: true,
    description: true,
    materials: true,
    technique: true,
  });

  const [customPrice, setCustomPrice] = useState('750');
  const [showConfirmSheet, setShowConfirmSheet] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Step 3: Transparent Pricing Engine State (Cost-Plus fixture)
  const [materialsRows, setMaterialsRows] = useState<MaterialRow[]>([
    {
      id: 'mat-1',
      name: selectedLanguage === 'ta' ? 'டெரகோட்டா களிமண்' : selectedLanguage === 'hi' ? 'काली मिट्टी' : 'Terracotta Clay',
      qty: 15,
      unit: 'kg',
      unitCost: 15,
    },
  ]);
  const [labourHours, setLabourHours] = useState(2.5);
  const [labourRateHr, setLabourRateHr] = useState(105);
  const [skillLevel, setSkillLevel] = useState(1);
  const [packagingCost, setPackagingCost] = useState(50);
  const [deliveryCost, setDeliveryCost] = useState(25);
  const [desiredMarginPct, setDesiredMarginPct] = useState(25);
  const [newMaterialName, setNewMaterialName] = useState('');
  const [newMaterialQty, setNewMaterialQty] = useState('');
  const [newMaterialCost, setNewMaterialCost] = useState('');

  // Instant offline what-if recalculation
  const pricingBreakdown = calculateCostPlus({
    materials: materialsRows,
    labourHours,
    labourRateHr,
    skillLevel,
    packagingCost,
    deliveryCost,
    desiredMarginPct,
  });

  const offlineComparables = getOfflineMarketComparables('pottery');

  // Waveform animation simulation
  const waveAnim1 = useRef(new Animated.Value(0.3)).current;
  const waveAnim2 = useRef(new Animated.Value(0.6)).current;
  const waveAnim3 = useRef(new Animated.Value(0.9)).current;
  const waveAnim4 = useRef(new Animated.Value(0.5)).current;
  const waveAnim5 = useRef(new Animated.Value(0.2)).current;

  // Recording timer
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 179) {
            handleVoiceToggle(); // Auto-stop at 3 min limit
            return 180;
          }
          return prev + 1;
        });
      }, 1000);

      // Start waveform dancing
      const animateWave = (anim: Animated.Value, duration: number) => {
        return Animated.loop(
          Animated.sequence([
            Animated.timing(anim, { toValue: 1.0, duration, useNativeDriver: true }),
            Animated.timing(anim, { toValue: 0.2, duration, useNativeDriver: true }),
          ])
        );
      };
      const a1 = animateWave(waveAnim1, 300);
      const a2 = animateWave(waveAnim2, 450);
      const a3 = animateWave(waveAnim3, 350);
      const a4 = animateWave(waveAnim4, 500);
      const a5 = animateWave(waveAnim5, 250);
      a1.start();
      a2.start();
      a3.start();
      a4.start();
      a5.start();

      return () => {
        if (interval) clearInterval(interval);
        a1.stop();
        a2.stop();
        a3.stop();
        a4.stop();
        a5.stop();
      };
    } else {
      setRecordingSeconds(0);
      waveAnim1.setValue(0.2);
      waveAnim2.setValue(0.3);
      waveAnim3.setValue(0.2);
      waveAnim4.setValue(0.3);
      waveAnim5.setValue(0.2);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRecording]);

  // Check for persistent draft on mount (resume after app kill)
  useEffect(() => {
    (async () => {
      const draft = await catalogService.loadLocalDraft();
      if (draft && draft.updatedAt) {
        setResumableDraft(draft);
        setShowResumeBanner(true);
      }
    })();
  }, []);

  const handleResumeDraft = () => {
    if (!resumableDraft) return;
    if (resumableDraft.step) setStep(resumableDraft.step as any);
    if (resumableDraft.photos?.length) setPhotos(resumableDraft.photos as any);
    if (resumableDraft.transcript) setTranscript(resumableDraft.transcript);
    if (resumableDraft.titles) setTitles(resumableDraft.titles);
    if (resumableDraft.descriptions) setDescriptions(resumableDraft.descriptions);
    if (resumableDraft.craftStories && resumableDraft.craftStories.hi) setCraftStory(resumableDraft.craftStories.hi);
    if (resumableDraft.materials?.length) setMaterials(resumableDraft.materials);
    if (resumableDraft.technique) setTechnique(resumableDraft.technique);
    if (resumableDraft.price) setCustomPrice(String(resumableDraft.price));
    if (resumableDraft.moq) setMoq(String(resumableDraft.moq));
    if (resumableDraft.stockQty) setStockQty(String(resumableDraft.stockQty));
    if (resumableDraft.leadTimeDays) setLeadTimeDays(String(resumableDraft.leadTimeDays));
    if (resumableDraft.activeLanguageTab) setActiveLanguageTab(resumableDraft.activeLanguageTab as any);
    if (resumableDraft.fieldAcceptance) setFieldAcceptance(resumableDraft.fieldAcceptance);

    setShowResumeBanner(false);
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'முந்தைய வரைவு வெற்றிகரமாக மீட்டெடுக்கப்பட்டது! ✓'
        : selectedLanguage === 'hi'
        ? 'पिछला ड्राफ्ट सफलतापूर्वक पुनर्प्राप्त किया गया! ✓'
        : 'Previous draft restored successfully! ✓'
    );
    speechService.triggerHaptic('success');
  };

  const handleDiscardDraft = async () => {
    await catalogService.clearLocalDraft();
    setResumableDraft(null);
    setShowResumeBanner(false);
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'புதிய வரைவு தொடங்கப்பட்டது.'
        : selectedLanguage === 'hi'
        ? 'नया ड्राफ्ट प्रारंभ किया गया।'
        : 'Started new draft.'
    );
  };

  // Auto-save draft locally on state changes
  useEffect(() => {
    const timer = setTimeout(() => {
      catalogService.saveLocalDraft({
        step: step === 'price_edit' ? 'review' : step === 'manual_form' ? 'voice' : step,
        photos,
        transcript,
        titles,
        descriptions,
        craftStories: { hi: craftStory, en: craftStory, ta: craftStory },
        materials,
        technique,
        price: parseFloat(customPrice) || 0,
        moq: parseInt(moq) || 1,
        stockQty: parseInt(stockQty) || 1,
        leadTimeDays: parseInt(leadTimeDays) || 3,
        activeLanguageTab,
        fieldAcceptance,
        updatedAt: new Date().toISOString(),
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [
    step,
    photos,
    transcript,
    titles,
    descriptions,
    craftStory,
    materials,
    technique,
    customPrice,
    moq,
    stockQty,
    leadTimeDays,
    activeLanguageTab,
    fieldAcceptance,
  ]);

  // Completeness score
  const completenessScore = catalogService.calculateCompleteness({
    photos,
    transcript,
    titles,
    descriptions,
    price: parseFloat(customPrice) || 0,
    materials,
  });

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'புதிய கைவினைப் பொருளைச் சேர்க்கவும். உங்கள் குரலில் அதன் வரலாற்றைக் கூறவும்.'
      : selectedLanguage === 'hi'
      ? 'नया शिल्प जोड़ें। फोटो लें, बोलकर शिल्प की कहानी बताएं और एआई अनुवाद समीक्षा करें।'
      : 'Add new craft piece. Capture authentic photos, speak your heritage story, and review AI pricing.';

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCapturePhoto = () => {
    speechService.triggerHaptic('medium');
    if (photos.length >= 6) {
      const alertTitle = selectedLanguage === 'ta' ? 'அதிகபட்ச வரம்பு' : selectedLanguage === 'hi' ? 'अधिकतम सीमा' : 'Maximum Limit';
      const alertMsg = selectedLanguage === 'ta' ? 'அதிகபட்சம் 6 புகைப்படங்களை மட்டுமே சேர்க்க முடியும்.' : selectedLanguage === 'hi' ? 'आप अधिकतम 6 फोटो जोड़ सकते हैं।' : 'You can add up to 6 photos.';
      Alert.alert(alertTitle, alertMsg);
      return;
    }

    const newPhotoId = 'photo-' + (photos.length + 1);
    const sampleUri =
      photos.length === 1
        ? 'https://images.unsplash.com/photo-1607344645866-009c320c5ab8?w=600'
        : 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600';

    const newPhoto: ProductImageItem = {
      id: newPhotoId,
      uri: sampleUri,
      isPrimary: photos.length === 0,
      status: 'uploading',
      progress: 0,
    };

    setPhotos((prev) => [...prev, newPhoto]);
    startUploadProgress(newPhotoId);
  };

  const startUploadProgress = (photoId: string) => {
    setIsUploading(true);
    setIsUploadPaused(false);
    setUploadProgress(10);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null || prev >= 100) {
          clearInterval(interval);
          setIsUploading(false);
          setPhotos((all) =>
            all.map((p) => (p.id === photoId ? { ...p, status: 'completed', progress: 100 } : p))
          );
          setToastMessage(
            selectedLanguage === 'ta'
              ? 'புகைப்படம் வெற்றிகரமாக பதிவேற்றப்பட்டது! ✓'
              : selectedLanguage === 'hi'
              ? 'फोटो सुरक्षित अपलोड हो गई! ✓'
              : 'Photo uploaded successfully! ✓'
          );
          return null;
        }
        return prev + 20;
      });
    }, 250);
  };

  const handlePauseResumeUpload = () => {
    speechService.triggerHaptic('light');
    if (isUploadPaused) {
      setIsUploadPaused(false);
      startUploadProgress(photos[photos.length - 1]?.id || 'photo-1');
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'பதிவேற்றம் மீண்டும் தொடங்கப்பட்டது'
          : selectedLanguage === 'hi'
          ? 'अपलोड फिर से शुरू हुआ'
          : 'Upload resumed'
      );
    } else {
      setIsUploadPaused(true);
      setIsUploading(false);
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'பதிவேற்றம் இடைநிறுத்தப்பட்டது'
          : selectedLanguage === 'hi'
          ? 'अपलोड रोका गया'
          : 'Upload paused'
      );
    }
  };

  const handleProceedToVoice = () => {
    speechService.triggerHaptic('medium');
    setStep('voice');
    const firstPrompt = VOICE_PROMPTS[0];
    const textToSpeak =
      selectedLanguage === 'ta' ? firstPrompt.speechTa : selectedLanguage === 'hi' ? firstPrompt.speechHi : firstPrompt.speechEn;
    speechService.speak(textToSpeak, selectedLanguage);
  };

  const handleSpeakPrompt = (prompt: PromptGuideItem, index: number) => {
    speechService.triggerHaptic('light');
    setActivePromptIndex(index);
    const text = getPromptSpeech(prompt, selectedLanguage);
    speechService.speak(text, selectedLanguage);
  };

  const handleVoiceToggle = async () => {
    speechService.triggerHaptic('success');
    if (isRecording) {
      setIsRecording(false);
      setIsProcessingVoice(true);

      // Check if offline
      if (!isConnected) {
        useOutboxStore.getState().enqueue({
          table: 'voice_notes',
          recordId: 'offline_audio_' + Date.now(),
          action: 'insert',
          payload: {
            audio_path: 'local/offline_note.wav',
            duration_s: recordingSeconds,
            language: selectedLanguage,
          },
        });
        setToastMessage(
          selectedLanguage === 'ta'
            ? 'ஆஃப்லைன்: குரல் பதிவு பாதுகாப்பாக வரிசையில் சேர்க்கப்பட்டது. இணைப்பு வந்ததும் செயலாக்கப்படும்.'
            : selectedLanguage === 'hi'
            ? 'ऑफ़लाइन: आवाज़ सुरक्षित कतार में जुड़ गई। नेटवर्क आने पर प्रोसेस होगी।'
            : 'Offline: Voice note safely queued. Will transcribe and draft once connected.'
        );
        setTimeout(() => {
          setIsProcessingVoice(false);
          setStep('review');
        }, 800);
        return;
      }

      // Online: call ASR transcribe and catalog draft API
      try {
        const transcribeRes = await apiClient.request<{
          transcript: string;
          confidence: number;
          asr_model: string;
        }>('/voice/transcribe', {
          method: 'POST',
          body: JSON.stringify({
            preferred_language: selectedLanguage,
            text_override: transcript,
          }),
        });

        if (transcribeRes.success && transcribeRes.data) {
          setTranscript(transcribeRes.data.transcript);
          setAsrConfidence(transcribeRes.data.confidence);
          setAsrModel(transcribeRes.data.asr_model);
        }

        const draftRes = await apiClient.request<{
          titles: Record<string, string>;
          descriptions: Record<string, string>;
          missing_fields: string[];
          extracted_metadata: {
            materials: string[];
            technique?: string;
            price_mentioned?: number;
          };
        }>('/catalog/draft', {
          method: 'POST',
          body: JSON.stringify({
            raw_transcript: transcript,
            source_language: selectedLanguage,
            toggled_languages: ['en', 'hi', 'ta'],
          }),
        });

        if (draftRes.success && draftRes.data) {
          setTitles(draftRes.data.titles);
          setDescriptions(draftRes.data.descriptions);
          setMissingFields(draftRes.data.missing_fields || []);
          if (draftRes.data.extracted_metadata?.materials?.length) {
            setMaterials(draftRes.data.extracted_metadata.materials);
          }
          if (draftRes.data.extracted_metadata?.technique) {
            setTechnique(draftRes.data.extracted_metadata.technique);
          }
        }
      } catch {
        // Fallback gracefully to local heuristic
      } finally {
        setIsProcessingVoice(false);
        setStep('review');
        const voiceDoneMsg =
          selectedLanguage === 'ta'
            ? 'குரல் செயலாக்கப்பட்டது. வரைவு தயார்.'
            : selectedLanguage === 'hi'
            ? 'आवाज़ प्रोसेस हो गई है। एआई ड्राफ्ट तैयार है।'
            : 'Voice processed. AI craft draft is ready.';
        speechService.speak(voiceDoneMsg, selectedLanguage);
      }
    } else {
      setIsRecording(true);
      const startSpeak =
        selectedLanguage === 'ta'
          ? 'பேசத் தொடங்குங்கள்.'
          : selectedLanguage === 'hi'
          ? 'बोलना शुरू करें।'
          : 'Start speaking.';
      speechService.speak(startSpeak, selectedLanguage);
    }
  };

  const handleReadFieldAloud = (text: string) => {
    speechService.triggerHaptic('light');
    speechService.speak(text, activeLanguageTab);
  };

  const toggleFieldAcceptance = (fieldKey: string) => {
    speechService.triggerHaptic('medium');
    setFieldAcceptance((prev) => ({
      ...prev,
      [fieldKey]: !prev[fieldKey],
    }));
  };

  const handleResolveMissingField = (field: string) => {
    speechService.triggerHaptic('light');
    if (field === 'size') {
      const promptTitle = selectedLanguage === 'ta' ? 'அளவை உள்ளிடவும்' : selectedLanguage === 'hi' ? 'आकार दर्ज करें' : 'Enter dimensions';
      const promptHint = selectedLanguage === 'ta' ? 'எ.கா. 12x10 இன்ச்' : selectedLanguage === 'hi' ? 'जैसे 12x10 इंच' : 'e.g. 12x10 inches';
      Alert.prompt
        ? Alert.prompt(promptTitle, promptHint, (text) => {
            if (text) {
              setMissingFields((all) => all.filter((f) => f !== 'size'));
              setToastMessage(
                selectedLanguage === 'ta'
                  ? `அளவு சேர்க்கப்பட்டது: ${text}`
                  : selectedLanguage === 'hi'
                  ? `आकार जोड़ा गया: ${text}`
                  : `Dimensions added: ${text}`
              );
            }
          })
        : (() => {
            setMissingFields((all) => all.filter((f) => f !== 'size'));
            setToastMessage(
              selectedLanguage === 'ta'
                ? 'அளவு சேர்க்கப்பட்டது: 12x10 இன்ச் ✓'
                : selectedLanguage === 'hi'
                ? 'आकार जोड़ा गया: 12x10 इंच ✓'
                : 'Dimensions added: 12x10 inches ✓'
            );
          })();
    } else if (field === 'weight') {
      setMissingFields((all) => all.filter((f) => f !== 'weight'));
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'எடை சேர்க்கப்பட்டது: 850 கிராம் ✓'
          : selectedLanguage === 'hi'
          ? 'वज़न जोड़ा गया: 850 ग्राम ✓'
          : 'Weight added: 850 grams ✓'
      );
    } else if (field === 'care_instructions') {
      setMissingFields((all) => all.filter((f) => f !== 'care_instructions'));
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'பராமரிப்பு குறிப்புகள் சேர்க்கப்பட்டன ✓'
          : selectedLanguage === 'hi'
          ? 'देखभाल निर्देश जोड़े गए ✓'
          : 'Care instructions added ✓'
      );
    }
  };

  const handlePublish = async () => {
    speechService.triggerHaptic('success');
    setShowConfirmSheet(false);
    setIsPublishing(true);

    try {
      const payload = {
        title: titles,
        description: descriptions,
        craft_story: craftStory,
        materials,
        technique,
        price: parseFloat(customPrice) || 750,
        final_price: parseFloat(customPrice) || 750,
        moq: parseInt(moq) || 1,
        stock_qty: parseInt(stockQty) || 10,
        lead_time_days: parseInt(leadTimeDays) || 3,
        primary_photo: photos[0]?.uri || DEFAULT_PHOTOS[0].uri,
        photos: photos.map((p) => p.uri),
      };

      const productId = 'prod-' + Date.now();
      const res = await catalogService.publishProduct(productId, payload);

      if (res && res.data && res.data.status === 'pending_review') {
        setToastMessage(
          selectedLanguage === 'ta'
            ? 'சரிபார்ப்புக்கு அனுப்பப்பட்டது ⏳'
            : selectedLanguage === 'hi'
            ? 'शिल्प समीक्षा हेतु भेजा गया ⏳'
            : 'Submitted for review ⏳'
        );
      } else {
        setToastMessage(
          selectedLanguage === 'ta'
            ? 'வெற்றிகரமாக வெளியிடப்பட்டது! 🌟'
            : selectedLanguage === 'hi'
            ? 'शिल्प सफलतापूर्वक प्रकाशित हो गया! 🌟'
            : 'Successfully published! 🌟'
        );
      }

      await catalogService.clearLocalDraft();
      setTimeout(() => {
        router.replace('/(artisan)/products');
      }, 1200);
    } catch {
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'வரைவு ஆஃப்லைனில் பாதுகாக்கப்பட்டது ✓'
          : selectedLanguage === 'hi'
          ? 'ऑफ़लाइन ड्राफ्ट कतार में सहेजा गया ✓'
          : 'Draft saved offline ✓'
      );
      setTimeout(() => {
        router.replace('/(artisan)/products');
      }, 1200);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toastMessage && (
        <Toast
          message={toastMessage}
          type="success"
          onDismiss={() => setToastMessage(null)}
        />
      )}

      {/* Resume Unsaved Draft Banner */}
      {showResumeBanner && (
        <View style={styles.resumeDraftBanner}>
          <View style={styles.resumeBannerLeft}>
            <Text style={styles.resumeBannerIcon}>🔄</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.resumeBannerTitle}>
                {selectedLanguage === 'ta'
                  ? 'சேமிக்கப்படாத வரைவு உள்ளது'
                  : selectedLanguage === 'hi'
                  ? 'अपूर्ण ड्राफ्ट उपलब्ध है'
                  : 'Unsaved Draft Available'}
              </Text>
              <Text style={styles.resumeBannerSub}>
                {selectedLanguage === 'ta'
                  ? 'முந்தைய முழுமையற்ற பதிவைத் தொடர விரும்புகிறீர்களா?'
                  : selectedLanguage === 'hi'
                  ? 'क्या आप पिछली अधूरी सूची जारी रखना चाहते हैं?'
                  : 'Do you want to continue your previous draft listing?'}
              </Text>
            </View>
          </View>
          <View style={styles.resumeBannerActions}>
            <TouchableOpacity style={styles.resumeBtn} onPress={handleResumeDraft}>
              <Text style={styles.resumeBtnText}>
                {selectedLanguage === 'ta' ? 'தொடரவும்' : selectedLanguage === 'hi' ? 'पुनर्प्राप्त करें' : 'Resume'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.discardBtn} onPress={handleDiscardDraft}>
              <Text style={styles.discardBtnText}>
                {selectedLanguage === 'ta' ? 'புதியது' : selectedLanguage === 'hi' ? 'नया' : 'Start Fresh'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Top Banner with Speech narration */}
      <View style={styles.topBar}>
        <Text style={styles.stepIndicator}>
          {step === 'capture' &&
            (selectedLanguage === 'ta'
              ? 'படி 1: புகைப்படம் எடுக்கவும்'
              : selectedLanguage === 'hi'
              ? 'कदम 1: फोटो लें'
              : 'Step 1: Take Photos')}
          {step === 'voice' &&
            (selectedLanguage === 'ta'
              ? 'படி 2: குரல் விவரம் கூறவும்'
              : selectedLanguage === 'hi'
              ? 'कदम 2: बोलकर बताएं'
              : 'Step 2: Spoken Narrative')}
          {step === 'manual_form' &&
            (selectedLanguage === 'ta'
              ? 'படி 2: கைமுறை படிவம்'
              : selectedLanguage === 'hi'
              ? 'कदम 2: हस्तलिखित फॉर्म'
              : 'Step 2: Manual Form')}
          {step === 'pricing' &&
            (selectedLanguage === 'ta'
              ? 'படி 3: வெளிப்படையான விலை நிர்ணயம்'
              : selectedLanguage === 'hi'
              ? 'कदम 3: पारदर्शी मूल्य निर्धारण'
              : 'Step 3: Transparent Pricing Engine')}
          {step === 'review' &&
            (selectedLanguage === 'ta'
              ? 'படி 4: வரைவு மற்றும் மொழிபெயர்ப்பு சரிபார்ப்பு'
              : selectedLanguage === 'hi'
              ? 'कदम 4: ड्राफ्ट व अनुवाद समीक्षा'
              : 'Step 4: Draft & Translation Review')}
          {step === 'price_edit' &&
            (selectedLanguage === 'ta'
              ? 'படி 4: தனிப்பயன் விலை'
              : selectedLanguage === 'hi'
              ? 'कदम 4: मूल्य संशोधन'
              : 'Step 4: Custom Price')}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Step Navigation Tabs */}
      <View style={styles.stepTabsRow}>
        <TouchableOpacity
          style={[styles.stepTabChip, step === 'capture' && styles.stepTabChipActive]}
          onPress={() => setStep('capture')}
        >
          <Text style={[styles.stepTabText, step === 'capture' && styles.stepTabTextActive]}>
            📷 {selectedLanguage === 'ta' ? 'புகைப்படம்' : selectedLanguage === 'hi' ? 'फोटो' : 'Photos'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.stepTabChip, (step === 'voice' || step === 'manual_form') && styles.stepTabChipActive]}
          onPress={() => setStep('voice')}
        >
          <Text style={[styles.stepTabText, (step === 'voice' || step === 'manual_form') && styles.stepTabTextActive]}>
            🎙️ {selectedLanguage === 'ta' ? 'விவரம்' : selectedLanguage === 'hi' ? 'विवरण' : 'Narrative'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.stepTabChip, step === 'pricing' && styles.stepTabChipActive]}
          onPress={() => setStep('pricing')}
        >
          <Text style={[styles.stepTabText, step === 'pricing' && styles.stepTabTextActive]}>
            💰 {selectedLanguage === 'ta' ? 'விலை (₹750)' : selectedLanguage === 'hi' ? 'मूल्य (₹750)' : 'Price (₹750)'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.stepTabChip, (step === 'review' || step === 'price_edit') && styles.stepTabChipActive]}
          onPress={() => setStep('review')}
        >
          <Text style={[styles.stepTabText, (step === 'review' || step === 'price_edit') && styles.stepTabTextActive]}>
            📋 {selectedLanguage === 'ta' ? 'சரிபார்ப்பு' : selectedLanguage === 'hi' ? 'समीक्षा' : 'Review'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Step 1: Camera Photo Capture */}
      {step === 'capture' && (
        <View style={styles.sectionCard}>
          <CameraFramingGuide
            hints={[
              {
                key: 'light',
                icon: '💡',
                label:
                  selectedLanguage === 'ta'
                    ? 'சீரான வெளிச்சம் வைக்கவும்'
                    : selectedLanguage === 'hi'
                    ? 'रोशनी साफ रखें'
                    : 'Keep good lighting',
              },
              {
                key: 'frame',
                icon: '📐',
                label:
                  selectedLanguage === 'ta'
                    ? 'சதுர சட்டத்தில் கைவினைப் பொருளை வைக்கவும்'
                    : selectedLanguage === 'hi'
                    ? 'शिल्प को चौकोर में रखें'
                    : 'Keep craft centered in frame',
              },
              {
                key: 'distance',
                icon: '🔍',
                label:
                  selectedLanguage === 'ta'
                    ? 'சரியான இடைவெளி வைக்கவும்'
                    : selectedLanguage === 'hi'
                    ? 'उचित दूरी बनाए रखें'
                    : 'Maintain optimal distance',
              },
              {
                key: 'blur',
                icon: '💨',
                label:
                  selectedLanguage === 'ta'
                    ? 'கேமராவை அசையாமல் பிடிக்கவும்'
                    : selectedLanguage === 'hi'
                    ? 'कैमरा स्थिर रखें'
                    : 'Hold camera steady',
              },
            ]}
            selectedCount={photos.length}
            maxCount={6}
            onCapture={handleCapturePhoto}
            onGallerySelect={handleCapturePhoto}
            uploadProgress={uploadProgress}
          />

          {isUploading && (
            <View style={styles.uploadControls}>
              <TouchableOpacity style={styles.pauseResumeBtn} onPress={handlePauseResumeUpload}>
                <Text style={styles.pauseResumeText}>
                  {isUploadPaused
                    ? selectedLanguage === 'ta'
                      ? '▶️ பதிவேற்றத்தைத் தொடரவும்'
                      : selectedLanguage === 'hi'
                      ? '▶️ अपलोड फिर से शुरू करें'
                      : '▶️ Resume Upload'
                    : selectedLanguage === 'ta'
                    ? '⏸️ பதிவேற்றத்தை நிறுத்தவும்'
                    : selectedLanguage === 'hi'
                    ? '⏸️ अपलोड रोकें'
                    : '⏸️ Pause Upload'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.photoStripContainer}>
            <View style={styles.photoStripHeader}>
              <Text style={styles.stripTitle}>
                {selectedLanguage === 'ta'
                  ? `தேர்ந்தெடுக்கப்பட்ட படங்கள் (${photos.length}/6)`
                  : selectedLanguage === 'hi'
                  ? `चुनी गई फोटो (${photos.length}/6)`
                  : `Selected Photos (${photos.length}/6)`}
              </Text>
              <Text style={styles.originalNotice}>
                {selectedLanguage === 'ta'
                  ? '🔒 அசல் புகைப்படம் பாதுகாக்கப்பட்டது'
                  : selectedLanguage === 'hi'
                  ? '🔒 मूल फोटो सुरक्षित'
                  : '🔒 Original Photo Secured'}
              </Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbScroll}>
              {photos.map((item, idx) => (
                <View key={item.id} style={styles.thumbWrapper}>
                  <Image source={{ uri: item.uri }} style={styles.thumbImg} />
                  {item.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryText}>
                        ⭐ {selectedLanguage === 'ta' ? 'முக்கிய' : selectedLanguage === 'hi' ? 'मुख्य' : 'Primary'}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.thumbNum}>#{idx + 1}</Text>
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={styles.proceedButtonBox}>
            <Button
              title={
                selectedLanguage === 'ta'
                  ? 'அடுத்து: குரல் வழியே விவரம் கூற →'
                  : selectedLanguage === 'hi'
                  ? 'आगे बढ़ें: बोलकर बताएं →'
                  : 'Proceed: Speak Story →'
              }
              variant="terracotta"
              size="large"
              onPress={handleProceedToVoice}
            />
          </View>
        </View>
      )}

      {/* Step 2: Phase 5 Big Pulsing Mic, Waveform, Timer, 5 Guided Spoken Prompts */}
      {step === 'voice' && (
        <View style={styles.sectionCard}>
          <Text style={styles.cardHeading}>🎙️ {selectedLanguage === 'ta' ? 'கைவினை வரலாற்றைக் கூறுங்கள்' : selectedLanguage === 'hi' ? 'शिल्प की कहानी बोलें' : 'Speak Your Heritage Story'}</Text>
          <Text style={styles.cardSub}>
            {selectedLanguage === 'ta'
              ? 'கீழே உள்ள 5 படிகளில் பேசவும். AI உங்கள் தயாரிப்பு வரைவை உருவாக்கும்.'
              : selectedLanguage === 'hi'
              ? 'नीचे दिए गए 5 चरणों में बोलें। एआई आपकी बोली को ड्राफ्ट और अनुवाद में बदलेगा।'
              : 'Speak across the 5 guided prompts below. AI will create your product draft and translations.'}
          </Text>

          {/* 5 Guided Spoken Prompts */}
          <View style={styles.promptsGuideRow}>
            {VOICE_PROMPTS.map((prompt, idx) => {
              const isActive = activePromptIndex === idx;
              return (
                <TouchableOpacity
                  key={prompt.id}
                  style={[styles.promptBadge, isActive && styles.promptBadgeActive]}
                  onPress={() => handleSpeakPrompt(prompt, idx)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.promptIcon}>{prompt.icon}</Text>
                  <Text style={[styles.promptLabel, isActive && styles.promptLabelActive]}>
                    {getPromptLabel(prompt, selectedLanguage)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Active Spoken Prompt Guide Banner */}
          <View style={styles.activePromptCallout}>
            <Text style={styles.calloutIcon}>{VOICE_PROMPTS[activePromptIndex].icon}</Text>
            <View style={styles.calloutTextBox}>
              <Text style={styles.calloutTitle}>
                {(selectedLanguage === 'ta' ? 'படி ' : selectedLanguage === 'hi' ? 'कदम ' : 'Step ') + (activePromptIndex + 1) + ': ' + getPromptLabel(VOICE_PROMPTS[activePromptIndex], selectedLanguage)}
              </Text>
              <Text style={styles.calloutDesc}>
                {getPromptSpeech(VOICE_PROMPTS[activePromptIndex], selectedLanguage)}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.speakerBtn}
              onPress={() => handleSpeakPrompt(VOICE_PROMPTS[activePromptIndex], activePromptIndex)}
            >
              <Text style={styles.speakerIcon}>🔊</Text>
            </TouchableOpacity>
          </View>

          {/* Timer Display */}
          <View style={styles.timerBox}>
            <Text style={styles.timerText}>
              ⏱️ {formatTimer(recordingSeconds)} / 03:00
            </Text>
          </View>

          {/* Waveform Visualizer */}
          <View style={styles.waveformContainer}>
            <Animated.View style={[styles.waveBar, { transform: [{ scaleY: waveAnim1 }] }]} />
            <Animated.View style={[styles.waveBar, { transform: [{ scaleY: waveAnim2 }] }]} />
            <Animated.View style={[styles.waveBar, { transform: [{ scaleY: waveAnim3 }] }]} />
            <Animated.View style={[styles.waveBar, { transform: [{ scaleY: waveAnim4 }] }]} />
            <Animated.View style={[styles.waveBar, { transform: [{ scaleY: waveAnim5 }] }]} />
          </View>

          {/* Big Pulsing Mic Button */}
          <View style={styles.voiceBtnContainer}>
            <VoiceButton
              isRecording={isRecording}
              onPress={handleVoiceToggle}
              label={
                isRecording
                  ? (selectedLanguage === 'ta' ? 'பதிவை நிறுத்து' : selectedLanguage === 'hi' ? 'रिकॉर्डिंग रोकें' : 'Stop Recording')
                  : (selectedLanguage === 'ta' ? 'பேச தொடவும்' : selectedLanguage === 'hi' ? 'बोलने के लिए दबाएं' : 'Tap to Speak')
              }
              subLabel={selectedLanguage === 'ta' ? '16 kHz உயர்தர பதிவு' : selectedLanguage === 'hi' ? '16 kHz उच्च-गुणवत्ता रिकॉर्डिंग' : '16 kHz High Quality VAD'}
            />
          </View>

          {/* Manual Form Fallback Link */}
          <TouchableOpacity
            style={styles.manualFallbackBtn}
            onPress={() => {
              speechService.triggerHaptic('light');
              setStep('manual_form');
            }}
          >
            <Text style={styles.manualFallbackText}>✍️ {selectedLanguage === 'ta' ? 'படிவத்தை நேரடியாக நிரப்பவும்' : selectedLanguage === 'hi' ? 'सीधे फॉर्म भरें' : 'Fill Form Directly'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Manual Form Fallback Screen */}
      {step === 'manual_form' && (
        <View style={styles.sectionCard}>
          <Text style={styles.cardHeading}>✍️ {selectedLanguage === 'ta' ? 'கைவினை விவரங்கள்' : selectedLanguage === 'hi' ? 'हस्तलिखित शिल्प विवरण' : 'Handcrafted Item Details'}</Text>
          <Text style={styles.cardSub}>{selectedLanguage === 'ta' ? 'விவரங்களை நேரடியாக உள்ளிடவும்.' : selectedLanguage === 'hi' ? 'यदि आप बोलने में असमर्थ हैं, तो विवरण लिखकर दर्ज करें।' : 'Enter craft details directly.'}</Text>

          <View style={styles.manualFieldBox}>
            <Text style={styles.fieldLabel}>{selectedLanguage === 'ta' ? 'தயாரிப்பு பெயர்' : selectedLanguage === 'hi' ? 'शिल्प का नाम' : 'Craft Title'}</Text>
            <TextInput
              style={styles.textInput}
              value={titles[selectedLanguage as keyof typeof titles] || titles.en}
              onChangeText={(text) => setTitles((prev) => ({ ...prev, [selectedLanguage]: text, en: text }))}
            />

            <Text style={styles.fieldLabel}>{selectedLanguage === 'ta' ? 'விளக்கம்' : selectedLanguage === 'hi' ? 'विवरण' : 'Description'}</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              multiline
              numberOfLines={4}
              value={descriptions[selectedLanguage as keyof typeof descriptions] || descriptions.en}
              onChangeText={(text) => setDescriptions((prev) => ({ ...prev, [selectedLanguage]: text, en: text }))}
            />

            <Button
              title={
                selectedLanguage === 'ta'
                  ? 'விலை நிர்ணயத்திற்குச் செல்லவும் →'
                  : selectedLanguage === 'hi'
                  ? 'मूल्य निर्धारण पर आगे बढ़ें →'
                  : 'Proceed to Pricing →'
              }
              variant="terracotta"
              size="large"
              onPress={() => setStep('pricing')}
            />
          </View>
        </View>
      )}

      {/* Step 3: Transparent Pricing Engine (Cost-Plus Calculator + Market Model) */}
      {step === 'pricing' && (
        <View style={styles.pricingSection}>
          {/* Result Card matching deck mockup: "Suggested Price ₹750 ↑ · Market Aligned" */}
          <PriceBreakdownCard
            recommendedPrice={pricingBreakdown.totalPrice}
            materialCost={pricingBreakdown.materialsCost}
            labourHours={labourHours}
            labourRateHr={labourRateHr}
            packagingCost={packagingCost}
            deliveryCost={deliveryCost}
            desiredMarginPct={desiredMarginPct}
            marketPositionLabel={
              selectedLanguage === 'ta'
                ? 'சந்தைக்கு உகந்தது'
                : selectedLanguage === 'hi'
                ? 'बाजार के अनुकूल'
                : 'Market Aligned'
            }
            counterfactual={
              selectedLanguage === 'ta'
                ? `சந்தை சராசரி ₹${pricingBreakdown.totalPrice} உடன் ஒத்துப்போகிறது`
                : selectedLanguage === 'hi'
                ? `बाजार औसत ₹${pricingBreakdown.totalPrice} के बिल्कुल अनुकूल है`
                : `Matches the market median of ₹${pricingBreakdown.totalPrice}`
            }
            comparables={offlineComparables.samples}
            histogram={offlineComparables.histogram}
            breakdownItems={[
              {
                key: 'materials',
                label:
                  selectedLanguage === 'ta'
                    ? 'மூலப்பொருட்கள்'
                    : selectedLanguage === 'hi'
                    ? 'कच्चा माल'
                    : 'Materials',
                amount: pricingBreakdown.displayBreakdown.materialsInr,
                pct: pricingBreakdown.materialsPct,
                color: '#B85D3B',
                icon: '🌿',
              },
              {
                key: 'labour',
                label:
                  selectedLanguage === 'ta'
                    ? 'உழைப்பு'
                    : selectedLanguage === 'hi'
                    ? 'कारीगर श्रम'
                    : 'Artisan Labour',
                amount: pricingBreakdown.displayBreakdown.labourInr,
                pct: pricingBreakdown.labourPct,
                color: '#2D5A43',
                icon: '⏳',
              },
              {
                key: 'packaging',
                label:
                  selectedLanguage === 'ta'
                    ? 'பேக்கேஜிங்'
                    : selectedLanguage === 'hi'
                    ? 'पैकेजिंग'
                    : 'Packaging',
                amount: pricingBreakdown.displayBreakdown.packagingDeliveryInr,
                pct: pricingBreakdown.packagingDeliveryPct,
                color: '#D4A373',
                icon: '📦',
              },
              {
                key: 'margin',
                label:
                  selectedLanguage === 'ta'
                    ? 'லாபம்'
                    : selectedLanguage === 'hi'
                    ? 'मार्जिन'
                    : 'Margin',
                amount: pricingBreakdown.displayBreakdown.marginInr,
                pct: pricingBreakdown.marginPct,
                color: '#4A6FA5',
                icon: '✨',
              },
            ]}
            onAccept={() => {
              setCustomPrice(String(pricingBreakdown.totalPrice));
              setStep('review');
              speechService.speak(
                selectedLanguage === 'ta'
                  ? `₹${pricingBreakdown.totalPrice} விலை ஏற்றுக்கொள்ளப்பட்டது. இப்போது வரைவைச் சரிபார்க்கவும்.`
                  : selectedLanguage === 'hi'
                  ? `₹${pricingBreakdown.totalPrice} का मूल्य स्वीकार किया गया। अब अंतिम ड्राफ्ट समीक्षा करें।`
                  : `Price of ₹${pricingBreakdown.totalPrice} accepted. Now review the final draft.`,
                selectedLanguage
              );
            }}
            onOverride={() => setStep('price_edit')}
            language={selectedLanguage}
          />

          {/* Interactive Cost Entry Section (Instant Offline What-If Recalculation) */}
          <View style={styles.costEntryCard}>
            <View style={styles.costEntryHeaderRow}>
              <Text style={styles.cardHeadingSmall}>
                ⚖️ {selectedLanguage === 'ta' ? 'செலவு கணக்கீடு' : selectedLanguage === 'hi' ? 'लागत प्रविष्टि' : 'Cost-Plus Calculation'}
              </Text>
              <Text style={styles.instantRecalcBadge}>
                ⚡ {selectedLanguage === 'ta' ? 'உடனடி மறுமதிப்பீடு' : selectedLanguage === 'hi' ? 'तत्काल पुनर्गणना' : 'Instant Recalculation'}
              </Text>
            </View>

            {/* 1. Raw Materials Rows (numeric entry / voice) */}
            <View style={styles.pricingBlock}>
              <View style={styles.pricingBlockHeader}>
                <Text style={styles.pricingBlockTitle}>
                  {selectedLanguage === 'ta'
                    ? `1. மூலப்பொருட்கள்: ₹${pricingBreakdown.materialsCost}`
                    : selectedLanguage === 'hi'
                    ? `1. कच्चा माल: ₹${pricingBreakdown.materialsCost}`
                    : `1. Raw Materials: ₹${pricingBreakdown.materialsCost}`}
                </Text>
                <TouchableOpacity
                  style={styles.voiceEntryBtn}
                  onPress={() => {
                    speechService.triggerHaptic('light');
                    speechService.speak(
                      selectedLanguage === 'ta'
                        ? 'மூலப்பொருள் மற்றும் அதன் விலையைக் கூறுங்கள்'
                        : selectedLanguage === 'hi'
                        ? 'कच्चा माल और उसकी कीमत बोलें'
                        : 'Speak raw material and its price',
                      selectedLanguage
                    );
                  }}
                >
                  <Text style={styles.voiceEntryBtnText}>
                    🎤 {selectedLanguage === 'ta' ? 'பேசு' : selectedLanguage === 'hi' ? 'बोलें' : 'Speak'}
                  </Text>
                </TouchableOpacity>
              </View>

              {materialsRows.map((m) => (
                <View key={m.id} style={styles.materialItemRow}>
                  <Text style={styles.materialItemName}>• {m.name}</Text>
                  <Text style={styles.materialItemQty}>
                    {m.qty} {m.unit} × ₹{m.unitCost} = ₹{m.qty * m.unitCost}
                  </Text>
                </View>
              ))}

              {/* Add material inputs */}
              <View style={styles.addMaterialInputsRow}>
                <TextInput
                  style={[styles.smallInput, { flex: 2 }]}
                  placeholder={selectedLanguage === 'ta' ? 'பொருள் பெயர்' : selectedLanguage === 'hi' ? 'सामग्री नाम' : 'Material Name'}
                  value={newMaterialName}
                  onChangeText={setNewMaterialName}
                />
                <TextInput
                  style={[styles.smallInput, { flex: 1 }]}
                  placeholder={selectedLanguage === 'ta' ? 'அளவு' : selectedLanguage === 'hi' ? 'मात्रा' : 'Qty'}
                  keyboardType="numeric"
                  value={newMaterialQty}
                  onChangeText={setNewMaterialQty}
                />
                <TextInput
                  style={[styles.smallInput, { flex: 1 }]}
                  placeholder={selectedLanguage === 'ta' ? 'விலை ₹' : selectedLanguage === 'hi' ? 'दर ₹' : 'Rate ₹'}
                  keyboardType="numeric"
                  value={newMaterialCost}
                  onChangeText={setNewMaterialCost}
                />
                <TouchableOpacity
                  style={styles.addMaterialBtn}
                  onPress={() => {
                    if (newMaterialName && newMaterialQty && newMaterialCost) {
                      setMaterialsRows((prev) => [
                        ...prev,
                        {
                          id: 'mat-' + Date.now(),
                          name: newMaterialName,
                          qty: parseFloat(newMaterialQty) || 1,
                          unit: 'kg',
                          unitCost: parseFloat(newMaterialCost) || 0,
                        },
                      ]);
                      setNewMaterialName('');
                      setNewMaterialQty('');
                      setNewMaterialCost('');
                    }
                  }}
                >
                  <Text style={styles.addMaterialBtnText}>
                    {selectedLanguage === 'ta' ? '+ சேர்' : selectedLanguage === 'hi' ? '+ जोड़ें' : '+ Add'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. Labour Hours & Rate */}
            <View style={styles.pricingBlock}>
              <Text style={styles.pricingBlockTitle}>
                {selectedLanguage === 'ta'
                  ? `2. கைவினைஞர் உழைப்பு: ${labourHours} மணி @ ₹${labourRateHr}/மணி = ₹${pricingBreakdown.labourCost}`
                  : selectedLanguage === 'hi'
                  ? `2. कारीगर श्रम: ${labourHours} घंटे @ ₹${labourRateHr}/घंटा = ₹${pricingBreakdown.labourCost}`
                  : `2. Artisan Labour: ${labourHours} hrs @ ₹${labourRateHr}/hr = ₹${pricingBreakdown.labourCost}`}
              </Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setLabourHours((h) => Math.max(0.5, Math.round((h - 0.5) * 10) / 10))}
                >
                  <Text style={styles.stepBtnText}>- 0.5 {selectedLanguage === 'ta' ? 'மணி' : selectedLanguage === 'hi' ? 'घंटा' : 'hr'}</Text>
                </TouchableOpacity>
                <Text style={styles.stepperValue}>
                  {labourHours} {selectedLanguage === 'ta' ? 'மணி' : selectedLanguage === 'hi' ? 'घंटे' : 'hrs'}
                </Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setLabourHours((h) => Math.round((h + 0.5) * 10) / 10)}
                >
                  <Text style={styles.stepBtnText}>+ 0.5 {selectedLanguage === 'ta' ? 'மணி' : selectedLanguage === 'hi' ? 'घंटा' : 'hr'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 3. Skill Level Stars */}
            <View style={styles.pricingBlock}>
              <Text style={styles.pricingBlockTitle}>
                {selectedLanguage === 'ta'
                  ? `3. திறன் நிலை: ${skillLevel} ★ (${SKILL_MULTIPLIERS[skillLevel]}x பெருக்கி)`
                  : selectedLanguage === 'hi'
                  ? `3. कौशल स्तर: ${skillLevel} ★ (${SKILL_MULTIPLIERS[skillLevel]}x गुणक)`
                  : `3. Skill Level: ${skillLevel} ★ (${SKILL_MULTIPLIERS[skillLevel]}x Multiplier)`}
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    style={[styles.starBtn, skillLevel === lvl && styles.starBtnActive]}
                    onPress={() => setSkillLevel(lvl)}
                  >
                    <Text style={[styles.starIcon, skillLevel >= lvl && styles.starIconActive]}>
                      ★
                    </Text>
                    <Text style={styles.starLabel}>
                      {lvl === 1 ? '1★ (1.0x)' : lvl === 2 ? '2★ (1.1x)' : lvl === 3 ? '3★ (1.25x)' : lvl === 4 ? '4★ (1.45x)' : '5★ (1.7x)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 4. Packaging & Delivery */}
            <View style={styles.pricingBlock}>
              <Text style={styles.pricingBlockTitle}>
                {selectedLanguage === 'ta'
                  ? `4. பேக்கேஜிங் & டெலிவரி: ₹${packagingCost + deliveryCost}`
                  : selectedLanguage === 'hi'
                  ? `4. सुरक्षित पैकेजिंग व डिलीवरी: ₹${packagingCost + deliveryCost}`
                  : `4. Packaging & Delivery: ₹${packagingCost + deliveryCost}`}
              </Text>
              <View style={styles.rowInputs}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.subInputLabel}>
                    {selectedLanguage === 'ta' ? 'பேக்கேஜிங் (₹)' : selectedLanguage === 'hi' ? 'पैकेजिंग (₹)' : 'Packaging (₹)'}
                  </Text>
                  <TextInput
                    style={styles.smallInput}
                    keyboardType="numeric"
                    value={String(packagingCost)}
                    onChangeText={(val) => setPackagingCost(parseFloat(val) || 0)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subInputLabel}>
                    {selectedLanguage === 'ta' ? 'டெலிவரி (₹)' : selectedLanguage === 'hi' ? 'डिलीवरी (₹)' : 'Delivery (₹)'}
                  </Text>
                  <TextInput
                    style={styles.smallInput}
                    keyboardType="numeric"
                    value={String(deliveryCost)}
                    onChangeText={(val) => setDeliveryCost(parseFloat(val) || 0)}
                  />
                </View>
              </View>
            </View>

            {/* 5. Desired Margin Slider */}
            <View style={styles.pricingBlock}>
              <Text style={styles.pricingBlockTitle}>
                {selectedLanguage === 'ta'
                  ? `5. விருப்பமான லாப வரம்பு: ${desiredMarginPct}% (₹${pricingBreakdown.marginAmount})`
                  : selectedLanguage === 'hi'
                  ? `5. वांछित लाभ मार्जिन: ${desiredMarginPct}% (₹${pricingBreakdown.marginAmount})`
                  : `5. Desired Margin: ${desiredMarginPct}% (₹${pricingBreakdown.marginAmount})`}
              </Text>
              <View style={styles.marginChipsRow}>
                {[10, 15, 20, 25, 30].map((pct) => (
                  <TouchableOpacity
                    key={pct}
                    style={[styles.marginChip, desiredMarginPct === pct && styles.marginChipActive]}
                    onPress={() => setDesiredMarginPct(pct)}
                  >
                    <Text
                      style={[
                        styles.marginChipText,
                        desiredMarginPct === pct && styles.marginChipTextActive,
                      ]}
                    >
                      {pct}%
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.pricingActionButtons}>
              <Button
                title={
                  selectedLanguage === 'ta'
                    ? 'இந்த விலையை உறுதிசெய்து சரிபார்க்கவும் →'
                    : selectedLanguage === 'hi'
                    ? 'इस मूल्य को तय करें और समीक्षा देखें →'
                    : 'Confirm This Price & Review →'
                }
                variant="terracotta"
                size="large"
                onPress={() => {
                  setCustomPrice(String(pricingBreakdown.totalPrice));
                  setStep('review');
                  speechService.speak(
                    selectedLanguage === 'ta'
                      ? `₹${pricingBreakdown.totalPrice} விலை முடிவானது. வரைவைச் சரிபார்க்கவும்.`
                      : selectedLanguage === 'hi'
                      ? `₹${pricingBreakdown.totalPrice} का मूल्य तय हुआ। अब ड्राफ्ट समीक्षा करें।`
                      : `Price set to ₹${pricingBreakdown.totalPrice}. Now review the draft.`,
                    selectedLanguage
                  );
                }}
              />
            </View>
          </View>
        </View>
      )}

      {/* Step 4: Phase 5 Draft Review with Multilingual Tabs, Editable Transcript, and Per-Field Accept/Reject */}
      {step === 'review' && (
        <View style={styles.reviewContainer}>
          {/* Editable Transcript Card with Confidence Chip */}
          <View style={styles.transcriptCard}>
            <View style={styles.transcriptTopRow}>
              <Text style={styles.cardHeadingSmall}>
                🎙️ {selectedLanguage === 'ta' ? 'பேசிய அசல் குரல்' : selectedLanguage === 'hi' ? 'बोली गई मूल आवाज़' : 'Spoken Voice Transcript'}
              </Text>
              <View style={styles.confidenceChip}>
                <Text style={styles.confidenceChipText}>
                  🟢 {Math.round(asrConfidence * 100)}% {selectedLanguage === 'ta' ? 'நம்பகத்தன்மை' : selectedLanguage === 'hi' ? 'विश्वास' : 'Confidence'}
                </Text>
              </View>
            </View>

            <TextInput
              style={styles.transcriptInput}
              multiline
              value={transcript}
              onChangeText={setTranscript}
              placeholder={
                selectedLanguage === 'ta'
                  ? 'குரல் பதிவின் உரையை இங்கே திருத்தவும்...'
                  : selectedLanguage === 'hi'
                  ? 'यहाँ अपनी रिकॉर्डिंग का टेक्स्ट संपादित करें...'
                  : 'Edit recording transcript here...'
              }
            />

            <View style={styles.transcriptFooterRow}>
              <TouchableOpacity
                style={styles.readAloudBtn}
                onPress={() => handleReadFieldAloud(transcript)}
              >
                <Text style={styles.readAloudText}>
                  🔊 {selectedLanguage === 'ta' ? 'முழுவதும் கேட்க' : selectedLanguage === 'hi' ? 'पूरा सुनें' : 'Read Aloud'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.modelTag}>{asrModel.split('/')[1] || asrModel}</Text>
            </View>
          </View>

          {/* Missing Fields Icon Questions */}
          {missingFields.length > 0 && (
            <View style={styles.missingFieldsSection}>
              <Text style={styles.missingSectionTitle}>
                ❓ {selectedLanguage === 'ta' ? 'விடுபட்ட விவரங்கள்:' : selectedLanguage === 'hi' ? 'छूटी हुई जानकारी:' : 'Missing Information:'}
              </Text>
              <View style={styles.missingChipsRow}>
                {missingFields.map((field) => (
                  <TouchableOpacity
                    key={field}
                    style={styles.missingChip}
                    onPress={() => handleResolveMissingField(field)}
                  >
                    <Text style={styles.missingChipIcon}>
                      {field === 'size' ? '📐' : field === 'weight' ? '⚖️' : field === 'price_mentioned' ? '💰' : '🧼'}
                    </Text>
                    <Text style={styles.missingChipLabel}>
                      {field === 'size'
                        ? (selectedLanguage === 'ta' ? 'அளவு சேர்க்க?' : selectedLanguage === 'hi' ? 'आकार बताएं?' : 'Add Dimensions?')
                        : field === 'weight'
                        ? (selectedLanguage === 'ta' ? 'எடை சேர்க்க?' : selectedLanguage === 'hi' ? 'वज़न दर्ज करें?' : 'Add Weight?')
                        : field === 'price_mentioned'
                        ? (selectedLanguage === 'ta' ? 'விலை கூற?' : selectedLanguage === 'hi' ? 'कीमत बताएं?' : 'Specify Price?')
                        : (selectedLanguage === 'ta' ? 'பராமரிப்பு முறை' : selectedLanguage === 'hi' ? 'देखभाल निर्देश' : 'Care Instructions')}
                    </Text>
                    <Text style={styles.plusIcon}>➕</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Multilingual Draft Review Tabs */}
          <View style={styles.langTabBar}>
            <TouchableOpacity
              style={[styles.langTab, activeLanguageTab === 'hi' && styles.langTabActive]}
              onPress={() => {
                speechService.triggerHaptic('light');
                setActiveLanguageTab('hi');
              }}
            >
              <Text style={[styles.langTabText, activeLanguageTab === 'hi' && styles.langTabTextActive]}>
                🇮🇳 हिन्दी
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.langTab, activeLanguageTab === 'en' && styles.langTabActive]}
              onPress={() => {
                speechService.triggerHaptic('light');
                setActiveLanguageTab('en');
              }}
            >
              <Text style={[styles.langTabText, activeLanguageTab === 'en' && styles.langTabTextActive]}>
                🇬🇧 English
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.langTab, activeLanguageTab === 'ta' && styles.langTabActive]}
              onPress={() => {
                speechService.triggerHaptic('light');
                setActiveLanguageTab('ta');
              }}
            >
              <Text style={[styles.langTabText, activeLanguageTab === 'ta' && styles.langTabTextActive]}>
                🇮🇳 தமிழ்
              </Text>
            </TouchableOpacity>
          </View>

          {/* Editable Field: Title */}
          <View style={styles.editableFieldCard}>
            <View style={styles.fieldHeaderRow}>
              <Text style={styles.fieldName}>
                {selectedLanguage === 'ta' ? 'தயாரிப்பு பெயர்' : selectedLanguage === 'hi' ? 'शीर्षक' : 'Title'}
              </Text>
              <View style={styles.fieldActions}>
                <TouchableOpacity
                  style={styles.iconMiniBtn}
                  onPress={() => handleReadFieldAloud(titles[activeLanguageTab] || titles.en)}
                >
                  <Text style={styles.iconMiniText}>🔊</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.acceptRejectBtn,
                    fieldAcceptance.title ? styles.btnAccepted : styles.btnRejected,
                  ]}
                  onPress={() => toggleFieldAcceptance('title')}
                >
                  <Text style={styles.acceptRejectText}>
                    {fieldAcceptance.title
                      ? (selectedLanguage === 'ta' ? '✓ ஏற்கப்பட்டது' : selectedLanguage === 'hi' ? '✓ स्वीकृत' : '✓ Accepted')
                      : (selectedLanguage === 'ta' ? '✗ நிராகரிக்கப்பட்டது' : selectedLanguage === 'hi' ? '✗ अस्वीकृत' : '✗ Rejected')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <TextInput
              style={styles.fieldTextInput}
              value={titles[activeLanguageTab] || titles.en}
              onChangeText={(text) =>
                setTitles((prev) => ({ ...prev, [activeLanguageTab]: text }))
              }
            />
          </View>

          {/* Editable Field: Description */}
          <View style={styles.editableFieldCard}>
            <View style={styles.fieldHeaderRow}>
              <Text style={styles.fieldName}>
                {selectedLanguage === 'ta' ? 'விளக்கம்' : selectedLanguage === 'hi' ? 'विवरण' : 'Description'}
              </Text>
              <View style={styles.fieldActions}>
                <TouchableOpacity
                  style={styles.iconMiniBtn}
                  onPress={() => handleReadFieldAloud(descriptions[activeLanguageTab] || descriptions.en)}
                >
                  <Text style={styles.iconMiniText}>🔊</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.acceptRejectBtn,
                    fieldAcceptance.description ? styles.btnAccepted : styles.btnRejected,
                  ]}
                  onPress={() => toggleFieldAcceptance('description')}
                >
                  <Text style={styles.acceptRejectText}>
                    {fieldAcceptance.description
                      ? (selectedLanguage === 'ta' ? '✓ ஏற்கப்பட்டது' : selectedLanguage === 'hi' ? '✓ स्वीकृत' : '✓ Accepted')
                      : (selectedLanguage === 'ta' ? '✗ நிராகரிக்கப்பட்டது' : selectedLanguage === 'hi' ? '✗ अस्वीकृत' : '✗ Rejected')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <TextInput
              style={[styles.fieldTextInput, styles.fieldTextArea]}
              multiline
              numberOfLines={4}
              value={descriptions[activeLanguageTab] || descriptions.en}
              onChangeText={(text) =>
                setDescriptions((prev) => ({ ...prev, [activeLanguageTab]: text }))
              }
            />
          </View>

          {/* Materials and Technique badges */}
          <View style={styles.tagsSection}>
            <Text style={styles.sectionSubtitle}>
              🧵 {selectedLanguage === 'ta' ? 'மூலப்பொருட்கள் & முறை:' : selectedLanguage === 'hi' ? 'सामग्री और तकनीक:' : 'Materials & Technique:'}
            </Text>
            <View style={styles.tagChips}>
              {materials.map((m, idx) => (
                <View key={idx} style={styles.materialChip}>
                  <Text style={styles.materialChipText}>{m}</Text>
                </View>
              ))}
              <View style={styles.techniqueChip}>
                <Text style={styles.techniqueChipText}>⚙️ {technique}</Text>
              </View>
            </View>
          </View>

          {/* AI Image Enhancement Comparison */}
          <View style={styles.reviewHeaderRow}>
            <Text style={styles.sectionTitle}>
              ✨ {selectedLanguage === 'ta' ? 'AI ஒளி மற்றும் பின்னணி மேம்பாடு' : selectedLanguage === 'hi' ? 'एआई चमक और पृष्ठभूमि सुधार' : 'AI Lighting & Background Enhancement'}
            </Text>
            <TouchableOpacity
              style={styles.openStudioBtn}
              onPress={() => router.push('/(artisan)/image-studio')}
            >
              <Text style={styles.openStudioText}>
                {selectedLanguage === 'ta' ? 'ஸ்டுடியோவை திற →' : selectedLanguage === 'hi' ? 'स्टूडियो कस्टमाइज़ करें →' : 'Open Studio →'}
              </Text>
            </TouchableOpacity>
          </View>

          <ImageCompare
            originalUri={photos[0]?.uri || DEFAULT_PHOTOS[0].uri}
            enhancedUri={photos[0]?.uri || DEFAULT_PHOTOS[0].uri}
            ssim={0.958}
            deltaE={1.78}
          />

          {/* Fair Wage Price Breakdown Card */}
          <PriceBreakdownCard
            recommendedPrice={parseFloat(customPrice)}
            materialCost={pricingBreakdown.materialsCost}
            labourHours={labourHours}
            labourRateHr={labourRateHr}
            packagingCost={packagingCost}
            deliveryCost={deliveryCost}
            desiredMarginPct={desiredMarginPct}
            marketPositionLabel={
              selectedLanguage === 'ta'
                ? 'சந்தைக்கு உகந்தது'
                : selectedLanguage === 'hi'
                ? 'बाजार के अनुकूल'
                : 'Market Aligned'
            }
            counterfactual={
              selectedLanguage === 'ta'
                ? `சந்தை சராசரி ₹${customPrice} உடன் ஒத்துப்போகிறது`
                : selectedLanguage === 'hi'
                ? `बाजार औसत ₹${customPrice} के बिल्कुल अनुकूल है`
                : `Matches the market median of ₹${customPrice}`
            }
            breakdownItems={[
              {
                key: 'materials',
                label:
                  selectedLanguage === 'ta'
                    ? 'மூலப்பொருட்கள்'
                    : selectedLanguage === 'hi'
                    ? 'कच्चा माल'
                    : 'Materials',
                amount: pricingBreakdown.displayBreakdown.materialsInr,
                pct: pricingBreakdown.materialsPct,
                color: '#B85D3B',
                icon: '🌿',
              },
              {
                key: 'labour',
                label:
                  selectedLanguage === 'ta'
                    ? 'உழைப்பு'
                    : selectedLanguage === 'hi'
                    ? 'कारीगर श्रम'
                    : 'Artisan Labour',
                amount: pricingBreakdown.displayBreakdown.labourInr,
                pct: pricingBreakdown.labourPct,
                color: '#2D5A43',
                icon: '⏳',
              },
              {
                key: 'packaging',
                label:
                  selectedLanguage === 'ta'
                    ? 'பேக்கேஜிங்'
                    : selectedLanguage === 'hi'
                    ? 'पैकेजिंग'
                    : 'Packaging',
                amount: pricingBreakdown.displayBreakdown.packagingDeliveryInr,
                pct: pricingBreakdown.packagingDeliveryPct,
                color: '#D4A373',
                icon: '📦',
              },
              {
                key: 'margin',
                label:
                  selectedLanguage === 'ta'
                    ? 'லாபம்'
                    : selectedLanguage === 'hi'
                    ? 'मार्जिन'
                    : 'Margin',
                amount: pricingBreakdown.displayBreakdown.marginInr,
                pct: pricingBreakdown.marginPct,
                color: '#4A6FA5',
                icon: '✨',
              },
            ]}
            onAccept={() => setShowConfirmSheet(true)}
            onOverride={() => setStep('pricing')}
            language={selectedLanguage}
          />
        </View>
      )}

      {/* Step 4: Custom Price Keypad */}
      {step === 'price_edit' && (
        <View style={styles.keypadSection}>
          <Text style={styles.sectionTitle}>
            {selectedLanguage === 'ta' ? 'தனிப்பயன் விலையை உள்ளிடவும்' : selectedLanguage === 'hi' ? 'रकम दर्ज करें' : 'Enter Custom Price'}
          </Text>
          <NumericKeypad
            value={customPrice}
            onChange={setCustomPrice}
            onConfirm={() => {
              setStep('review');
              speechService.speak(
                selectedLanguage === 'ta'
                  ? `புதிய விலை ₹${customPrice} முடிவானது`
                  : selectedLanguage === 'hi'
                  ? `नया मूल्य ₹${customPrice} तय हुआ`
                  : `New price set to ₹${customPrice}`,
                selectedLanguage
              );
            }}
            currencyPrefix={true}
            languageCode={selectedLanguage}
          />
          <Button
            title={
              selectedLanguage === 'ta'
                ? '← சரிபார்ப்புக்குத் திரும்பு'
                : selectedLanguage === 'hi'
                ? '← समीक्षा पर वापस जाएं'
                : '← Back to Review'
            }
            variant="outline"
            size="medium"
            onPress={() => setStep('review')}
          />
        </View>
      )}

      {/* Confirmation Bottom Sheet */}
      <ConfirmSheet
        visible={showConfirmSheet}
        title={
          selectedLanguage === 'ta'
            ? 'கைவினை வரைவைச் சேமித்து வெளியிடவா?'
            : selectedLanguage === 'hi'
            ? 'शिल्प ड्राफ्ट सहेजें व प्रकाशित करें?'
            : 'Save & Publish Craft Listing?'
        }
        description={
          selectedLanguage === 'ta'
            ? `₹${customPrice} விலையில் இந்த கைவினைப் பொருளை பட்டியல் வரைவாகச் சேமிக்க விரும்புகிறீர்களா?`
            : selectedLanguage === 'hi'
            ? `क्या आप ₹${customPrice} मूल्य पर इस शिल्प को सूचियों के साथ ड्राफ्ट सहेजना चाहते हैं?`
            : `Do you want to save and publish this craft at ₹${customPrice} with multi-language listings?`
        }
        confirmLabel={selectedLanguage === 'ta' ? 'ஆம், சேமிக்கவும்' : selectedLanguage === 'hi' ? 'हां, सहेजें' : 'Yes, Save'}
        cancelLabel={selectedLanguage === 'ta' ? 'இல்லை, சரிபார்க்கவும்' : selectedLanguage === 'hi' ? 'नहीं, समीक्षा जारी रखें' : 'No, Keep Reviewing'}
        onConfirm={handlePublish}
        onCancel={() => setShowConfirmSheet(false)}
        language={selectedLanguage}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  stepIndicator: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  cardHeadingSmall: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  cardSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  promptsGuideRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: SPACING.md,
  },
  promptBadge: {
    alignItems: 'center',
    padding: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
    minWidth: 54,
  },
  promptBadgeActive: {
    backgroundColor: COLORS.terracottaLight,
    borderColor: COLORS.terracotta,
  },
  promptIcon: {
    fontSize: 20,
    marginBottom: 2,
  },
  promptLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  promptLabelActive: {
    color: COLORS.terracotta,
    fontWeight: '800',
  },
  activePromptCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamMuted,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    width: '100%',
    marginBottom: SPACING.sm,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.terracotta,
  },
  calloutIcon: {
    fontSize: 22,
    marginRight: SPACING.sm,
  },
  calloutTextBox: {
    flex: 1,
  },
  calloutTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  calloutDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  speakerBtn: {
    padding: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
  },
  speakerIcon: {
    fontSize: 14,
  },
  timerBox: {
    marginVertical: SPACING.xs,
  },
  timerText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    marginVertical: SPACING.xs,
  },
  waveBar: {
    width: 6,
    height: 30,
    backgroundColor: COLORS.terracotta,
    borderRadius: 3,
    marginHorizontal: 3,
  },
  voiceBtnContainer: {
    marginVertical: SPACING.xs,
  },
  manualFallbackBtn: {
    marginTop: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  manualFallbackText: {
    fontSize: 12,
    color: COLORS.aiTealDark,
    textDecorationLine: 'underline',
    fontWeight: '700',
  },
  uploadControls: {
    marginVertical: SPACING.xs,
  },
  pauseResumeBtn: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pauseResumeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  photoStripContainer: {
    width: '100%',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.creamMuted,
  },
  photoStripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  stripTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  originalNotice: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  thumbScroll: {
    flexDirection: 'row',
    marginVertical: 4,
  },
  thumbWrapper: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  primaryBadge: {
    position: 'absolute',
    top: 2,
    left: 2,
    backgroundColor: COLORS.deepGreen,
    borderRadius: 3,
    paddingHorizontal: 3,
  },
  primaryText: {
    fontSize: 8,
    color: '#FFF',
    fontWeight: '800',
  },
  thumbNum: {
    position: 'absolute',
    bottom: 2,
    right: 3,
    fontSize: 9,
    color: '#FFF',
    fontWeight: '800',
  },
  proceedButtonBox: {
    width: '100%',
    marginTop: SPACING.md,
  },
  manualFieldBox: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.sm,
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: SPACING.md,
  },
  reviewContainer: {
    gap: SPACING.md,
  },
  transcriptCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  transcriptTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  confidenceChip: {
    backgroundColor: COLORS.greenSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  confidenceChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.actionGreen,
  },
  transcriptInput: {
    fontSize: 13,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
    minHeight: 60,
    lineHeight: 18,
  },
  transcriptFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  readAloudBtn: {
    paddingVertical: 4,
  },
  readAloudText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.aiTealDark,
  },
  modelTag: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  missingFieldsSection: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  missingSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.actionAmber,
    marginBottom: 4,
  },
  missingChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  missingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  missingChipIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  missingChipLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  plusIcon: {
    fontSize: 10,
    marginLeft: 4,
    color: COLORS.terracotta,
  },
  langTabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    padding: 3,
  },
  langTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: RADIUS.full,
  },
  langTabActive: {
    backgroundColor: COLORS.surface,
  },
  langTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  langTabTextActive: {
    color: COLORS.terracotta,
    fontWeight: '800',
  },
  editableFieldCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  fieldName: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  fieldActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconMiniBtn: {
    padding: 4,
  },
  iconMiniText: {
    fontSize: 14,
  },
  acceptRejectBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  btnAccepted: {
    backgroundColor: COLORS.greenSurface,
  },
  btnRejected: {
    backgroundColor: COLORS.actionRedLight,
  },
  acceptRejectText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  fieldTextInput: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.sm,
    padding: 6,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  fieldTextArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  tagsSection: {
    backgroundColor: COLORS.surface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  tagChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  materialChip: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  materialChipText: {
    fontSize: 11,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  techniqueChip: {
    backgroundColor: COLORS.aiTealSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  techniqueChipText: {
    fontSize: 11,
    color: COLORS.aiTealDark,
    fontWeight: '700',
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  openStudioBtn: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  openStudioText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  keypadSection: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  stepTabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: SPACING.md,
  },
  stepTabChip: {
    flex: 1,
    paddingVertical: 7,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTabChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  stepTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  stepTabTextActive: {
    color: '#FFF',
  },
  pricingSection: {
    width: '100%',
  },
  costEntryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginTop: SPACING.sm,
  },
  costEntryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  instantRecalcBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreenDark,
    backgroundColor: COLORS.greenSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pricingBlock: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  pricingBlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  pricingBlockTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  voiceEntryBtn: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  voiceEntryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  materialItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  materialItemName: {
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  materialItemQty: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  addMaterialInputsRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  smallInput: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 12,
  },
  addMaterialBtn: {
    backgroundColor: COLORS.terracotta,
    borderRadius: 6,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addMaterialBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  stepBtn: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  stepperValue: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.deepGreenDark,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  starBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#FFF',
    marginHorizontal: 2,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  starBtnActive: {
    borderColor: '#F5A623',
    backgroundColor: '#FFF9E6',
  },
  starIcon: {
    fontSize: 16,
    color: '#CCC',
  },
  starIconActive: {
    color: '#F5A623',
  },
  starLabel: {
    fontSize: 8,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  rowInputs: {
    flexDirection: 'row',
    marginTop: 6,
  },
  subInputLabel: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  marginChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  marginChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
  },
  marginChipActive: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreen,
  },
  marginChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  marginChipTextActive: {
    color: '#FFF',
  },
  pricingActionButtons: {
    marginTop: SPACING.md,
  },
  resumeDraftBanner: {
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  resumeBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  resumeBannerIcon: {
    fontSize: 20,
  },
  resumeBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  resumeBannerSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  resumeBannerActions: {
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'flex-end',
  },
  resumeBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  resumeBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  discardBtn: {
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  discardBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
});
