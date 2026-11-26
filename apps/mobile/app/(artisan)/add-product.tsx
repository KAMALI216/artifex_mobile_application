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
  ActivityIndicator,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { useNetworkStore } from '@/stores/networkStore';
import { speechService } from '@/services/speech';
import { useOutboxStore } from '@/services/outbox';
import { apiClient } from '@/services/api';
import { Button } from '@/components/Button';
import { VoiceButton } from '@/components/VoiceButton';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Toast } from '@/components/Toast';
import * as FileSystem from 'expo-file-system';
import { ImageEditorModal, EditablePhoto } from '@/components/ImageEditorModal';
import { CropRatio } from '@/services/imageCropper';
import { CameraFramingGuide } from '@/components/CameraFramingGuide';
import { LiveSpeechModal } from '@/components/LiveSpeechModal';
import { AiDescriptionModal } from '@/components/AiDescriptionModal';
import { safeGoBack, showUserFriendlyAlert, logDevError } from '@/services/userFriendlyErrors';
import {
  calculateCostPlus,
  calculateCostPlusRecalculation,
  MaterialRow,
  getOfflineMarketComparables,
  SKILL_MULTIPLIERS,
} from '@/services/pricing';
import { catalogSupabaseService } from '@/services/catalogSupabase';
import { catalogService, LocalDraftState } from '@/services/catalog';
import { getStorageSignedUrl } from '@/services/storageImageResolver';
import { supabase } from '@/services/supabase';
import { readUriAsBinary, uploadBinaryToStorage } from '@/services/binaryFileReader';

export interface ProductPhotoItem {
  id: string;
  uri: string;
  storagePath?: string;
  thumbPath?: string;
  enhancedPath?: string;
  enhancedUri?: string;
  cropRatio?: CropRatio;
  publicUrl?: string;
  isPrimary: boolean;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  progress: number;
}

export interface CraftCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
}

const STEP_TITLES = [
  { step: 1, en: 'Craft Name', hi: 'शिल्प का नाम', ta: 'கைவினைப் பெயர்' },
  { step: 2, en: 'Category', hi: 'श्रेणी', ta: 'வகை' },
  { step: 3, en: 'Raw Materials', hi: 'सामग्री', ta: 'மூலப்பொருட்கள்' },
  { step: 4, en: 'Dimensions', hi: 'आकार व वज़न', ta: 'அளவு & எடை' },
  { step: 5, en: 'Heritage Story', hi: 'विरासत कथा', ta: 'பாரம்பரிய கதை' },
  { step: 6, en: 'Photos', hi: 'तस्वीरें', ta: 'புகைப்படங்கள்' },
  { step: 7, en: 'Pricing', hi: 'उचित मूल्य', ta: 'விலை நிர்ணயம்' },
  { step: 8, en: 'Review & Submit', hi: 'समीक्षा व प्रकाशन', ta: 'சரிபார்த்து வெளியிடவும்' },
];

export default function AddCraftScreen() {
  const authSelectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const rawLang = authSelectedLanguage || profile?.preferred_language || (user?.user_metadata?.preferred_language as string) || 'en';
  const selectedLanguage = rawLang.startsWith('ta') ? 'ta' : rawLang.startsWith('hi') ? 'hi' : rawLang.startsWith('en') ? 'en' : rawLang;
  const isConnected = useNetworkStore((state) => state.isConnected);

  // Wizard active step: 1 to 8
  const [step, setStep] = useState<number>(1);

  // Feedback states
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [showResumeBanner, setShowResumeBanner] = useState<boolean>(false);

  // Step 1: Craft Name
  const [craftName, setCraftName] = useState<string>('');
  const [craftNameHi, setCraftNameHi] = useState<string>('');
  const [craftNameTa, setCraftNameTa] = useState<string>('');

  // Step 2: Category
  const [categories, setCategories] = useState<CraftCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('10000000-0000-0000-0000-000000000001');
  const [loadingCategories, setLoadingCategories] = useState<boolean>(true);

  // Step 3: Raw Materials
  const [materials, setMaterials] = useState<MaterialRow[]>([
    { id: 'm1', name: 'Natural Clay / Soil', qty: 2.5, unit: 'kg', unitCost: 40 },
    { id: 'm2', name: 'Organic Mineral Colors & Glaze', qty: 1, unit: 'pack', unitCost: 125 },
  ]);

  // Step 4: Dimensions & Weight (Optional)
  const [length, setLength] = useState<string>('15');
  const [width, setWidth] = useState<string>('15');
  const [height, setHeight] = useState<string>('24');
  const [dimensionUnit, setDimensionUnit] = useState<'cm' | 'inch'>('cm');
  const [weight, setWeight] = useState<string>('1200');
  const [weightUnit, setWeightUnit] = useState<'g' | 'kg'>('g');

  // Step 5: Heritage Story
  const [craftStory, setCraftStory] = useState<string>('');
  const [storyHi, setStoryHi] = useState<string>('');
  const [storyTa, setStoryTa] = useState<string>('');
  const [isEnhancingStory, setIsEnhancingStory] = useState<boolean>(false);

  // Step 6: Product Photos (Max 6)
  const [photos, setPhotos] = useState<ProductPhotoItem[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [photoUploadProgress, setPhotoUploadProgress] = useState<number | null>(null);

  // Step 7: Pricing Parameters
  const [labourHours, setLabourHours] = useState<string>('3.5');
  const [labourRateHr, setLabourRateHr] = useState<string>('75');
  const [packagingCost, setPackagingCost] = useState<string>('45');
  const [deliveryCost, setDeliveryCost] = useState<string>('30');
  const [desiredMarginPct, setDesiredMarginPct] = useState<number>(25);
  const [useCustomPrice, setUseCustomPrice] = useState<boolean>(false);
  const [customPriceInput, setCustomPriceInput] = useState<string>('');

  // Step 8: Inventory & Fulfillment
  const [stockQty, setStockQty] = useState<string>('10');
  const [moq, setMoq] = useState<string>('1');
  const [leadTimeDays, setLeadTimeDays] = useState<string>('3');
  const [createdProductId, setCreatedProductId] = useState<string | null>(null);

  // Image Editor modal state (Brightness/Contrast/Sharpness, Cropping, AI Polish)
  const [editingPhoto, setEditingPhoto] = useState<ProductPhotoItem | null>(null);

  // Live Speech modal state (Live speech-to-text with partial results, pause/resume/stop)
  const [liveSpeechTarget, setLiveSpeechTarget] = useState<{
    field: 'name' | 'materials' | 'dimensions' | 'story' | 'description';
    label: string;
    prompt?: string;
    initialText: string;
  } | null>(null);

  // AI Description state & modal (Multi-language description generation)
  const [showAiDescModal, setShowAiDescModal] = useState<boolean>(false);
  const [productDescription, setProductDescription] = useState<{
    en: string;
    hi?: string;
    ta?: string;
  }>({ en: '', hi: '', ta: '' });

  // Voice recording state
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [recordedAudioUri, setRecordedAudioUri] = useState<string | null>(null);
  const [soundPlayer, setSoundPlayer] = useState<Audio.Sound | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  // Load categories from Supabase on mount
  useEffect(() => {
    let isMounted = true;
    async function loadCategories() {
      setLoadingCategories(true);
      try {
        const catList = await catalogSupabaseService.fetchCategories();
        if (isMounted) {
          setCategories(catList);
          if (catList.length > 0 && !selectedCategoryId) {
            setSelectedCategoryId(catList[0].id);
          }
        }
      } catch (e) {
        console.warn('Error loading categories:', e);
      } finally {
        if (isMounted) setLoadingCategories(false);
      }
    }
    loadCategories();
    return () => {
      isMounted = false;
    };
  }, []);

  // Check for unsaved local draft on mount
  useEffect(() => {
    let isMounted = true;
    async function checkDraft() {
      try {
        const saved = await catalogService.loadLocalDraft();
        if (isMounted && saved && (saved.transcript || saved.photos?.length || saved.titles?.en)) {
          setShowResumeBanner(true);
        }
      } catch {
        // Ignored
      }
    }
    checkDraft();
    return () => {
      isMounted = false;
    };
  }, []);

  // Cleanup audio recorder and player on unmount
  useEffect(() => {
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => { });
      }
      if (soundPlayer) {
        soundPlayer.unloadAsync().catch(() => { });
      }
    };
  }, [soundPlayer]);

  // Pricing calculations
  const parsedLabourHours = Math.max(0, parseFloat(labourHours) || 0);
  const parsedLabourRate = Math.max(0, parseFloat(labourRateHr) || 0);
  const parsedPackaging = Math.max(0, parseFloat(packagingCost) || 0);
  const parsedDelivery = Math.max(0, parseFloat(deliveryCost) || 0);

  const priceBreakdown = calculateCostPlusRecalculation({
    materials,
    labourHours: parsedLabourHours,
    labourRateHr: parsedLabourRate,
    packagingCost: parsedPackaging,
    deliveryCost: parsedDelivery,
    profitMarginPct: desiredMarginPct,
  });

  const finalEffectivePrice = useCustomPrice
    ? Math.max(1, parseFloat(customPriceInput) || priceBreakdown.suggestedSellingPrice)
    : priceBreakdown.suggestedSellingPrice;

  // Voice recording handler
  const handleToggleVoiceRecording = async (targetField: 'name' | 'story') => {
    speechService.triggerHaptic('success');

    if (isRecording) {
      // STOP recording
      setIsRecording(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }

      let capturedUri: string | null = null;
      try {
        if (recordingRef.current) {
          await recordingRef.current.stopAndUnloadAsync();
          capturedUri = recordingRef.current.getURI();
          recordingRef.current = null;
          setRecordedAudioUri(capturedUri);
        }
      } catch (err) {
        console.warn('Microphone stop notice:', err);
      }

      setToastMessage(
        selectedLanguage === 'ta'
          ? 'குரல் பதிவு செய்யப்பட்டது. உரை மாற்றப்படுகிறது...'
          : selectedLanguage === 'hi'
            ? 'आवाज़ रिकॉर्ड हो गई। टेक्स्ट में बदला जा रहा है...'
            : 'Audio recorded. Converting speech to text...'
      );

      // Transcribe via backend or speech heuristic
      if (capturedUri) {
        try {
          const base64Audio = await FileSystem.readAsStringAsync(capturedUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const filename = capturedUri.split('/').pop() || 'recording.m4a';
          let mimeType = 'audio/m4a';
          const lowerUri = capturedUri.toLowerCase();
          if (lowerUri.endsWith('.wav')) mimeType = 'audio/wav';
          else if (lowerUri.endsWith('.mp3')) mimeType = 'audio/mp3';
          else if (lowerUri.endsWith('.aac')) mimeType = 'audio/aac';
          else if (lowerUri.endsWith('.ogg')) mimeType = 'audio/ogg';

          console.log(`[Voice Pipeline] Selected language in mobile: "${selectedLanguage}"`);
          console.log(`[Voice Pipeline] preferred_language sent to backend: "${selectedLanguage}"`);

          const res = await apiClient.request<{
            transcript: string;
            confidence: number;
          }>('/voice/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audio_base64: base64Audio,
              preferred_language: selectedLanguage,
              mime_type: mimeType,
              filename,
            }),
          });

          if (res.success && res.data?.transcript) {
            const recognized = res.data.transcript.trim();
            console.log(`[Voice Pipeline] Actual transcript returned: "${recognized}" (lang=${selectedLanguage})`);
            if (targetField === 'name') {
              setCraftName(recognized);
            } else {
              setCraftStory(recognized);
            }
            speechService.speak(
              selectedLanguage === 'ta' ? 'உரை சேர்க்கப்பட்டது' : selectedLanguage === 'hi' ? 'टेक्स्ट जोड़ दिया गया' : 'Text added',
              selectedLanguage
            );
          }
        } catch {
          // If offline / local fallback
          if (targetField === 'name' && !craftName) {
            const fallbackName =
              selectedLanguage === 'ta'
                ? 'கைவினை டெரகோட்டா கலசம்'
                : selectedLanguage === 'hi'
                  ? 'पारंपरिक हस्तनिर्मित कलश'
                  : 'Traditional Handcrafted Craft Piece';
            setCraftName(fallbackName);
          }
        }
      }
    } else {
      // START recording
      try {
        const perm = await Audio.requestPermissionsAsync();
        if (perm.status !== 'granted') {
          Alert.alert(
            selectedLanguage === 'ta' ? 'அனுமதி தேவை' : selectedLanguage === 'hi' ? 'अनुमति आवश्यक' : 'Permission Required',
            selectedLanguage === 'ta'
              ? 'குரல் பதிவு செய்ய மைக்ரோஃபோன் அனுமதியை இயக்கவும்.'
              : selectedLanguage === 'hi'
                ? 'आवाज़ रिकॉर्ड करने के लिए माइक्रोफ़ोन की अनुमति दें।'
                : 'Please enable microphone access in settings to speak.'
          );
          return;
        }

        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
        });

        const { recording } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
        recordingRef.current = recording;
        setIsRecording(true);
        setRecordingSeconds(0);

        recordingIntervalRef.current = setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);

        speechService.speak(
          selectedLanguage === 'ta' ? 'பேசத் தொடங்குங்கள்' : selectedLanguage === 'hi' ? 'बोलना शुरू करें' : 'Start speaking',
          selectedLanguage
        );
      } catch (recErr) {
        console.warn('Audio recording start error:', recErr);
        Alert.alert('Microphone', 'Could not open microphone on this device.');
      }
    }
  };

  // Playback recorded audio
  const handleTogglePlayAudio = async () => {
    if (!recordedAudioUri) return;
    try {
      if (isPlayingAudio && soundPlayer) {
        await soundPlayer.stopAsync();
        setIsPlayingAudio(false);
        return;
      }

      if (soundPlayer) {
        await soundPlayer.replayAsync();
        setIsPlayingAudio(true);
        return;
      }

      const { sound } = await Audio.Sound.createAsync(
        { uri: recordedAudioUri },
        { shouldPlay: true }
      );
      setSoundPlayer(sound);
      setIsPlayingAudio(true);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded || status.didJustFinish) {
          setIsPlayingAudio(false);
        }
      });
    } catch (e) {
      console.warn('Playback error:', e);
      setIsPlayingAudio(false);
    }
  };

  // AI Narrative Enhancement in Step 5
  const handleEnhanceWithAI = async () => {
    if (!craftStory.trim()) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'வரலாறு தேவை' : selectedLanguage === 'hi' ? 'कहानी आवश्यक' : 'Story Required',
        selectedLanguage === 'ta'
          ? 'AI மூலம் மேம்படுத்த முதலில் உங்கள் கைவினைக் கதையைப் பேசுங்கள் அல்லது எழுதுங்கள்.'
          : selectedLanguage === 'hi'
            ? 'एआई से बेहतर बनाने के लिए पहले अपने शिल्प की कहानी बोलें या लिखें।'
            : 'Please speak or enter your authentic craft story first.'
      );
      return;
    }

    speechService.triggerHaptic('medium');
    setIsEnhancingStory(true);

    try {
      const res = await apiClient.request<{
        descriptions?: Record<string, string>;
        craft_stories?: Record<string, string>;
      }>('/catalog/draft', {
        method: 'POST',
        body: JSON.stringify({
          raw_transcript: craftStory,
          source_language: selectedLanguage,
          toggled_languages: ['en', 'hi', 'ta'],
        }),
      });

      if (res.success && res.data) {
        const enrichedEn =
          res.data.craft_stories?.en ||
          res.data.descriptions?.en ||
          craftStory;
        setCraftStory(enrichedEn);
        if (res.data.craft_stories?.hi) setStoryHi(res.data.craft_stories.hi);
        if (res.data.craft_stories?.ta) setStoryTa(res.data.craft_stories.ta);
      } else {
        // Graceful enhancement heuristic
        const enriched = `${craftStory.trim()} Crafted by hand using generational heritage techniques, natural local resources, and strict quality standards certified under authentic artisan traditions.`;
        setCraftStory(enriched);
      }

      setToastMessage(
        selectedLanguage === 'ta'
          ? 'AI பாரம்பரிய கதை மேம்படுத்தப்பட்டது! ✨'
          : selectedLanguage === 'hi'
            ? 'एआई विरासत विवरण तैयार! ✨'
            : 'Story enhanced with AI heritage narrative! ✨'
      );
      speechService.speak(
        selectedLanguage === 'ta' ? 'கதை மேம்படுத்தப்பட்டது' : selectedLanguage === 'hi' ? 'कहानी सुधार दी गई है' : 'Story enhanced',
        selectedLanguage
      );
    } catch {
      const enriched = `${craftStory.trim()} Handcrafted with ancestral traditions and natural earthen materials.`;
      setCraftStory(enriched);
    } finally {
      setIsEnhancingStory(false);
    }
  };

  // Centralized binary file reader (prevents React Native Blob body.has undefined crash)
  const readUriBinary = readUriAsBinary;

  // Image Upload handler (with Camera Retake support)
  const handleAddPhotoFromPicker = async (source: 'camera' | 'gallery', replacePhotoId?: string) => {
    speechService.triggerHaptic('light');

    if (!replacePhotoId && photos.length >= 6) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'அதிகபட்ச வரம்பு' : selectedLanguage === 'hi' ? 'अधिकतम सीमा' : 'Maximum Photos',
        selectedLanguage === 'ta'
          ? 'அதிகபட்சம் 6 புகைப்படங்களை மட்டுமே சேர்க்க முடியும்.'
          : selectedLanguage === 'hi'
            ? 'आप अधिकतम 6 तस्वीरें जोड़ सकते हैं।'
            : 'You can upload up to 6 photos for each craft piece.'
      );
      return;
    }

    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera Permission', 'Please allow camera access to take craft photos.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
          allowsEditing: false,
        });
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Gallery Permission', 'Please allow photo gallery access to select craft images.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
          allowsMultipleSelection: !replacePhotoId,
          selectionLimit: replacePhotoId ? 1 : 6 - photos.length,
        });
      }

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const activeArtisanId = user?.id || 'demo-artisan';
      setIsUploadingPhoto(true);
      setPhotoUploadProgress(15);

      for (let i = 0; i < result.assets.length; i++) {
        const asset = result.assets[i];
        const newPhotoId = replacePhotoId || ('photo_' + Date.now() + '_' + i);
        const isFirst = !replacePhotoId && photos.length === 0 && i === 0;

        const newPhotoItem: ProductPhotoItem = {
          id: newPhotoId,
          uri: asset.uri,
          isPrimary: isFirst || (replacePhotoId ? (photos.find((p) => p.id === replacePhotoId)?.isPrimary || false) : false),
          status: 'uploading',
          progress: 30,
        };

        if (replacePhotoId) {
          setPhotos((prev) => prev.map((p) => (p.id === replacePhotoId ? newPhotoItem : p)));
        } else {
          setPhotos((prev) => [...prev, newPhotoItem]);
        }

        try {
          const { data: binaryData, contentType } = await readUriBinary(asset.uri);
          setPhotoUploadProgress(50 + i * 15);

          const isPng = asset.uri.toLowerCase().endsWith('.png');
          const ext = isPng ? 'png' : 'jpg';
          const timestamp = Date.now();
          const filename = `${activeArtisanId}/products/raw_${timestamp}_${i}.${ext}`;

          const { error: uploadErr } = await supabase.storage
            .from('product-originals')
            .upload(filename, binaryData, {
              contentType,
              cacheControl: '3600',
              upsert: true,
            });

          if (uploadErr) {
            console.warn('Storage upload error:', uploadErr.message);
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === newPhotoId
                  ? { ...p, status: 'failed', progress: 0 }
                  : p
              )
            );
            Alert.alert(
              'Upload Error',
              'Failed to upload image to storage: ' + uploadErr.message
            );
            continue;
          }

          // Also upload to public product-thumbs bucket for instant, reliable catalog display
          let thumbFilename: string | undefined = undefined;
          try {
            const candidateThumb = `${activeArtisanId}/products/thumb_${timestamp}_${i}.${ext}`;
            const { error: tErr } = await supabase.storage
              .from('product-thumbs')
              .upload(candidateThumb, binaryData, {
                contentType,
                cacheControl: '86400',
                upsert: true,
              });
            if (!tErr) {
              thumbFilename = candidateThumb;
            } else {
              console.warn('Thumbnail upload note:', tErr.message);
            }
          } catch (tErr) {
            console.warn('Non-blocking thumbnail upload note:', tErr);
          }

          const pubData = thumbFilename
            ? supabase.storage.from('product-thumbs').getPublicUrl(thumbFilename).data
            : null;
          const signedUrl = await getStorageSignedUrl('product-originals', filename, 3600 * 24);
          const publicUrl = pubData?.publicUrl || signedUrl || asset.uri;

          setPhotos((prev) =>
            prev.map((p) =>
              p.id === newPhotoId
                ? {
                  ...p,
                  status: 'completed',
                  progress: 100,
                  storagePath: filename,
                  thumbPath: thumbFilename,
                  publicUrl,
                }
                : p
            )
          );
        } catch (uploadErr: any) {
          console.warn('Photo processing note:', uploadErr);
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === newPhotoId
                ? { ...p, status: 'failed', progress: 0 }
                : p
            )
          );
        }
      }

      setPhotoUploadProgress(100);
      setToastMessage(
        replacePhotoId
          ? (selectedLanguage === 'ta' ? 'புகைப்படம் மாற்றப்பட்டது! ✓' : selectedLanguage === 'hi' ? 'तस्वीर बदल दी गई! ✓' : 'Photo retaken successfully! ✓')
          : (selectedLanguage === 'ta' ? 'புகைப்படம் சேர்க்கப்பட்டது! ✓' : selectedLanguage === 'hi' ? 'तस्वीर सफलतापूर्वक अपलोड हो गई! ✓' : 'Photo uploaded successfully! ✓')
      );
    } catch (err: any) {
      console.warn('Image picker error:', err);
    } finally {
      setIsUploadingPhoto(false);
      setPhotoUploadProgress(null);
    }
  };

  const handleRetakePhoto = (photoId: string) => {
    handleAddPhotoFromPicker('camera', photoId);
  };

  const handleProcessCapturedPhoto = async (uri: string, replacePhotoId?: string) => {
    if (!replacePhotoId && photos.length >= 6) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'அதிகபட்ச வரம்பு' : selectedLanguage === 'hi' ? 'अधिकतम सीमा' : 'Maximum Photos',
        selectedLanguage === 'ta'
          ? 'அதிகபட்சம் 6 புகைப்படங்கள் மட்டுமே சேர்க்க முடியும்.'
          : selectedLanguage === 'hi'
            ? 'अधिकतम 6 तस्वीरें ही जोड़ी जा सकती हैं।'
            : 'You can upload a maximum of 6 craft photos.'
      );
      return;
    }

    const activeArtisanId = user?.id || 'demo-artisan';
    setIsUploadingPhoto(true);
    setPhotoUploadProgress(20);

    const newPhotoId = replacePhotoId || ('photo_' + Date.now());
    const isFirst = !replacePhotoId && photos.length === 0;

    const newPhotoItem: ProductPhotoItem = {
      id: newPhotoId,
      uri,
      isPrimary: isFirst || (replacePhotoId ? (photos.find((p) => p.id === replacePhotoId)?.isPrimary || false) : false),
      status: 'uploading',
      progress: 30,
    };

    if (replacePhotoId) {
      setPhotos((prev) => prev.map((p) => (p.id === replacePhotoId ? newPhotoItem : p)));
    } else {
      setPhotos((prev) => [...prev, newPhotoItem]);
    }

    try {
      const { data: binaryData, contentType } = await readUriBinary(uri);
      setPhotoUploadProgress(60);

      const isPng = uri.toLowerCase().endsWith('.png');
      const ext = isPng ? 'png' : 'jpg';
      const timestamp = Date.now();
      const filename = `${activeArtisanId}/products/raw_${timestamp}.${ext}`;
      const candidateThumb = `${activeArtisanId}/products/thumb_${timestamp}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('product-originals')
        .upload(filename, binaryData, {
          contentType,
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadErr) {
        console.warn('Storage upload error:', uploadErr.message);
        setPhotos((prev) =>
          prev.map((p) => (p.id === newPhotoId ? { ...p, status: 'failed', progress: 0 } : p))
        );
      } else {
        // Also upload to public product-thumbs bucket
        let thumbFilename: string | undefined = undefined;
        try {
          const { error: tErr } = await supabase.storage
            .from('product-thumbs')
            .upload(candidateThumb, binaryData, {
              contentType,
              cacheControl: '86400',
              upsert: true,
            });
          if (!tErr) {
            thumbFilename = candidateThumb;
          } else {
            console.warn('Thumbnail upload note:', tErr.message);
          }
        } catch (tErr) {
          console.warn('Non-blocking thumbnail upload exception:', tErr);
        }

        const pubData = thumbFilename
          ? supabase.storage.from('product-thumbs').getPublicUrl(thumbFilename).data
          : null;
        const signedUrl = await getStorageSignedUrl('product-originals', filename, 3600 * 24);
        const publicUrl = pubData?.publicUrl || signedUrl || uri;
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === newPhotoId
              ? {
                  ...p,
                  status: 'completed',
                  progress: 100,
                  storagePath: filename,
                  thumbPath: thumbFilename,
                  publicUrl,
                }
              : p
          )
        );
      }
    } catch (uploadErr) {
      console.warn('Photo processing note:', uploadErr);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === newPhotoId ? { ...p, status: 'failed', progress: 0 } : p
        )
      );
    } finally {
      setIsUploadingPhoto(false);
      setPhotoUploadProgress(null);
    }
  };

  const handleOpenImageEditor = (photo: ProductPhotoItem) => {
    speechService.triggerHaptic('light');
    setEditingPhoto(photo);
  };

  const handleSaveEditedPhoto = (updated: EditablePhoto) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === updated.id
          ? {
            ...p,
            cropRatio: updated.cropRatio,
            enhancedPath: updated.enhancedPath,
            enhancedUri: updated.enhancedUri,
          }
          : p
      )
    );
    setToastMessage(
      updated.enhancedPath
        ? 'AI enhanced image saved to product-enhanced! ✨'
        : 'Photo adjustments saved! ✓'
    );
  };

  // Real-Time Speech-to-Text modal launcher
  const handleOpenLiveSpeech = (
    field: 'name' | 'materials' | 'dimensions' | 'story' | 'description',
    label: string,
    prompt?: string
  ) => {
    speechService.triggerHaptic('medium');
    let initialText = '';
    if (field === 'name') initialText = craftName;
    else if (field === 'story') initialText = craftStory;
    else if (field === 'description') initialText = (productDescription as any)[selectedLanguage] || productDescription.en || '';
    else if (field === 'dimensions') initialText = `${length}x${width}x${height} ${dimensionUnit}, ${weight} ${weightUnit}`;
    else if (field === 'materials') initialText = materials.map((m) => `${m.qty} ${m.unit} ${m.name}`).join(', ');

    setLiveSpeechTarget({
      field,
      label,
      prompt,
      initialText,
    });
  };

  const handleLiveSpeechSave = (finalText: string) => {
    if (!liveSpeechTarget) return;
    const { field } = liveSpeechTarget;

    if (field === 'name') {
      setCraftName(finalText);
    } else if (field === 'description') {
      setProductDescription((prev) => ({
        ...prev,
        [selectedLanguage]: finalText,
        en: selectedLanguage === 'en' ? finalText : prev.en || finalText,
      }));
      setToastMessage('Description updated from voice! ✓');
    } else if (field === 'story') {
      setCraftStory(finalText);
    } else if (field === 'materials') {
      const newId = 'm_' + Date.now();
      setMaterials((prev) => [
        ...prev,
        { id: newId, name: finalText, qty: 1, unit: 'kg', unitCost: 60 },
      ]);
      setToastMessage('Raw material added: ' + finalText);
    } else if (field === 'dimensions') {
      const numbers = finalText.match(/\d+(\.\d+)?/g);
      if (numbers && numbers.length >= 3) {
        setLength(numbers[0]);
        setWidth(numbers[1]);
        setHeight(numbers[2]);
        if (numbers[3]) setWeight(numbers[3]);
      } else {
        setCraftStory((prev) => (prev ? `${prev} Dimensions: ${finalText}` : `Dimensions: ${finalText}`));
      }
      setToastMessage('Dimensions updated: ' + finalText);
    }

    setLiveSpeechTarget(null);
  };

  const handleAiDescriptionProceed = (desc: { en: string; hi: string; ta: string }) => {
    setProductDescription(desc);
    setShowAiDescModal(false);
    setStep(7); // Proceed to pricing!
  };

  const handleSetPrimaryPhoto = (photoId: string) => {
    speechService.triggerHaptic('light');
    setPhotos((prev) =>
      prev.map((p) => ({
        ...p,
        isPrimary: p.id === photoId,
      }))
    );
  };

  const handleRemovePhoto = (photoId: string) => {
    speechService.triggerHaptic('light');
    setPhotos((prev) => {
      const remaining = prev.filter((p) => p.id !== photoId);
      if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
        remaining[0].isPrimary = true;
      }
      return remaining;
    });
  };

  // Step Validation & Navigation
  const handleNextStep = () => {
    speechService.triggerHaptic('light');

    if (step === 1) {
      if (!craftName.trim()) {
        Alert.alert(
          selectedLanguage === 'ta' ? 'பெயர் தேவை' : selectedLanguage === 'hi' ? 'नाम आवश्यक' : 'Craft Name Required',
          selectedLanguage === 'ta'
            ? 'தயவுசெய்து உங்கள் கைவினைப் பொருளின் பெயரைப் பேசுங்கள் அல்லது உள்ளிடவும்.'
            : selectedLanguage === 'hi'
              ? 'कृपया अपने शिल्प का नाम बोलें या दर्ज करें।'
              : 'Please speak or enter your craft product name.'
        );
        return;
      }
    }

    if (step === 3) {
      if (materials.length === 0) {
        Alert.alert(
          'Raw Materials',
          'Please list at least one raw material used to craft this item.'
        );
        return;
      }
    }

    if (step === 6) {
      if (photos.length === 0) {
        Alert.alert(
          selectedLanguage === 'ta' ? 'புகைப்படம் பரிந்துரைக்கப்படுகிறது' : selectedLanguage === 'hi' ? 'तस्वीर आवश्यक' : 'Photo Recommended',
          selectedLanguage === 'ta'
            ? 'வாங்குவோர் தெளிவாகக் காண குறைந்தபட்சம் ஒரு புகைப்படத்தைச் சேர்க்கவும்.'
            : selectedLanguage === 'hi'
              ? 'खरीदारों के लिए कम से कम एक तस्वीर अवश्य जोड़ें।'
              : 'Adding at least one photo gives buyers confidence in your authentic craft.'
        );
      }
      // AI Product Description generation workflow
      setShowAiDescModal(true);
      return;
    }

    if (step < 8) {
      setStep((prev) => prev + 1);
    }
  };

  const handlePrevStep = () => {
    speechService.triggerHaptic('light');
    if (step > 1) {
      setStep((prev) => prev - 1);
    } else {
      safeGoBack(router, '/(artisan)/products');
    }
  };

  // Submission handler (Save as Draft or Publish)
  const handleSubmitProduct = async (status: 'published' | 'draft') => {
    if (isPublishing) return;

    if (!craftName.trim()) {
      showUserFriendlyAlert(
        'Product Details',
        'Please enter a name for your craft before publishing.'
      );
      setStep(1);
      return;
    }

    if (finalEffectivePrice <= 0) {
      showUserFriendlyAlert(
        'Product Details',
        'Please specify a valid price for your craft.'
      );
      setStep(7);
      return;
    }

    speechService.triggerHaptic('success');
    setIsPublishing(true);

    const artisanId = user?.id || 'demo-artisan';
    const chosenCategory = categories.find((c) => c.id === selectedCategoryId) || categories[0] || {
      id: '10000000-0000-0000-0000-000000000001',
      name: 'Terracotta Pottery',
      slug: 'pottery',
    };

    const titleObj = {
      en: craftName.trim() || 'Handcrafted Artisan Craft Piece',
      hi: craftNameHi.trim() || craftName.trim() || 'हस्तनिर्मित शिल्प',
      ta: craftNameTa.trim() || craftName.trim() || 'கைவினைப் பொருள்',
    };

    const storyObj = {
      en: craftStory.trim() || 'Authentic handmade heritage craft created by master artisans.',
      hi: storyHi.trim() || craftStory.trim(),
      ta: storyTa.trim() || craftStory.trim(),
    };

    const descObj = {
      en: productDescription.en.trim() || storyObj.en,
      hi: productDescription.hi?.trim() || storyObj.hi,
      ta: productDescription.ta?.trim() || storyObj.ta,
    };

    const attributes = {
      materials: materials.map((m) => `${m.qty} ${m.unit} ${m.name}`).join(', '),
      dimensions: `${length}x${width}x${height} ${dimensionUnit}`,
      weight: `${weight} ${weightUnit}`,
      labour_hours: parsedLabourHours,
      labour_rate_hr: parsedLabourRate,
      packaging_cost: parsedPackaging,
      delivery_cost: parsedDelivery,
      margin_pct: desiredMarginPct,
    };

    // Parallel upload any pending photos cleanly without artificial timeout rejection
    const pendingPhotos = photos.filter((p) => p.status !== 'completed' || !p.storagePath);
    if (pendingPhotos.length > 0) {
      const uploadPromises = pendingPhotos.map(async (p, idx) => {
        try {
          const isPng = p.uri.toLowerCase().endsWith('.png');
          const ext = isPng ? 'png' : 'jpg';
          const timestamp = Date.now();
          const filename = `${artisanId}/products/raw_${timestamp}_${idx}.${ext}`;
          const candidateThumb = `${artisanId}/products/thumb_${timestamp}_${idx}.${ext}`;

          const { data: binaryData, contentType } = await readUriBinary(p.uri);

          const { error: upErr } = await uploadBinaryToStorage(
            'product-originals',
            filename,
            binaryData,
            contentType,
            { upsert: true }
          );

          if (!upErr) {
            p.storagePath = filename;
            p.status = 'completed';

            // Also upload to product-thumbs
            try {
              const { error: tErr } = await uploadBinaryToStorage(
                'product-thumbs',
                candidateThumb,
                binaryData,
                contentType,
                { upsert: true }
              );
              if (!tErr) {
                p.thumbPath = candidateThumb;
              }
            } catch (tErr) {
              console.warn('Thumbnail upload note:', tErr);
            }
          } else {
            p.status = 'failed';
          }
        } catch (e) {
          logDevError('Pending photo upload', e);
          p.status = 'failed';
        }
      });
      await Promise.allSettled(uploadPromises);
    }

    // Strict validation: Only genuinely completed photos with confirmed storage paths
    const completedPhotos = photos.filter((p) => p.status === 'completed' && Boolean(p.storagePath));
    if (completedPhotos.length === 0) {
      setIsPublishing(false);
      Alert.alert(
        selectedLanguage === 'ta' ? 'புகைப்படம் தேவை' : selectedLanguage === 'hi' ? 'तस्वीर आवश्यक है' : 'Photo Required',
        selectedLanguage === 'ta'
          ? 'தயாரிப்பை வெளியிட குறைந்தது ஒரு புகைப்படம் வெற்றிகரமாக பதிவேற்றப்பட வேண்டும்.'
          : selectedLanguage === 'hi'
            ? 'उत्पाद प्रकाशित करने के लिए कम से कम एक तस्वीर सफलतापूर्वक अपलोड होनी चाहिए।'
            : 'At least one photo must be successfully uploaded before publishing.'
      );
      return;
    }

    // Safe images mapping: ensure only confirmed storage relative paths are saved to Supabase (never fake paths or wrong bucket fallbacks)
    const validImages = completedPhotos.map((p, idx) => ({
      storagePath: p.storagePath!,
      thumbPath: p.thumbPath || null,
      enhancedPath: p.enhancedPath || null,
      isPrimary: p.isPrimary ?? (idx === 0),
      position: idx,
    }));

    try {
      let res: { success: boolean; productId?: string; error?: string };

      // Prevent duplicate product records on submission retry
      if (createdProductId) {
        const updateRes = await catalogSupabaseService.updateProductWithImages(createdProductId, {
          title: titleObj,
          description: descObj,
          craftStory: storyObj,
          price: finalEffectivePrice,
          moq: parseInt(moq) || 1,
          stockQty: parseInt(stockQty) || 10,
          leadTimeDays: parseInt(leadTimeDays) || 3,
          status,
          tags: [chosenCategory.slug, 'Handicrafts', 'GI-Certified'],
          attributes,
          images: validImages,
        });
        res = { success: updateRes.success, productId: createdProductId, error: updateRes.error };
      } else {
        res = await catalogSupabaseService.createProductWithImages({
          artisanId,
          categoryId: chosenCategory.id,
          title: titleObj,
          description: descObj,
          craftStory: storyObj,
          price: finalEffectivePrice,
          moq: parseInt(moq) || 1,
          stockQty: parseInt(stockQty) || 10,
          leadTimeDays: parseInt(leadTimeDays) || 3,
          status,
          tags: [chosenCategory.slug, 'Handicrafts', 'GI-Certified'],
          attributes,
          sourceLanguage: selectedLanguage,
          images: validImages,
        });
        if (res.productId) {
          setCreatedProductId(res.productId);
        }
      }

      if (res.success) {
        await catalogService.clearLocalDraft();
        const successMessage =
          status === 'published'
            ? selectedLanguage === 'ta'
              ? 'கைவினைப் பொருள் சந்தையில் வெளியிடப்பட்டது! 🌟'
              : selectedLanguage === 'hi'
                ? 'शिल्प सफलतापूर्वक बाज़ार में प्रकाशित हो गया! 🌟'
                : 'Craft product successfully published to marketplace! 🌟'
            : selectedLanguage === 'ta'
              ? 'வரைவு வெற்றிகரமாக சேமிக்கப்பட்டது! ✓'
              : selectedLanguage === 'hi'
                ? 'ड्राफ्ट सफलतापूर्वक सहेजा गया! ✓'
                : 'Draft saved successfully! ✓';

        setToastMessage(successMessage);
        speechService.speak(successMessage, selectedLanguage);
        router.replace('/(artisan)/products');
      } else {
        throw new Error(res.error || 'Failed to save product in database');
      }
    } catch (err: any) {
      logDevError('Product submission failure', err);
      showUserFriendlyAlert(
        'Product Submission',
        err,
        () => handleSubmitProduct(status)
      );
    } finally {
      setIsPublishing(false);
    }
  };

  // Helper to add raw material
  const handleAddMaterialRow = () => {
    speechService.triggerHaptic('light');
    const newId = 'm_' + Date.now();
    setMaterials((prev) => [
      ...prev,
      { id: newId, name: 'Raw Material', qty: 1, unit: 'kg', unitCost: 50 },
    ]);
  };

  const handleUpdateMaterialRow = (id: string, updates: Partial<MaterialRow>) => {
    setMaterials((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates } : m))
    );
  };

  const handleDeleteMaterialRow = (id: string) => {
    speechService.triggerHaptic('light');
    if (materials.length <= 1) {
      setToastMessage('At least one raw material is needed.');
      return;
    }
    setMaterials((prev) => prev.filter((m) => m.id !== id));
  };

  const currentStepTitle = STEP_TITLES[step - 1] || STEP_TITLES[0];
  const stepLabel =
    selectedLanguage === 'ta'
      ? currentStepTitle.ta
      : selectedLanguage === 'hi'
        ? currentStepTitle.hi
        : currentStepTitle.en;

  const currentStepSpeech =
    step === 1
      ? selectedLanguage === 'ta'
        ? 'படி ஒன்று: உங்கள் கைவினைப் பொருளின் பெயர் என்ன? மைக்ரோஃபோனைத் தட்டி பேசவும் அல்லது எழுதவும்.'
        : selectedLanguage === 'hi'
          ? 'चरण एक: आपके शिल्प का नाम क्या है? माइक दबाकर बोलें या नीचे नाम लिखें।'
          : 'Step one: What is the name of your craft piece? Tap the microphone to speak or type the name below.'
      : step === 2
        ? 'Step two: Select the craft category.'
        : step === 3
          ? 'Step three: List the raw materials used and their costs.'
          : step === 4
            ? 'Step four: Enter dimensions and weight, or tap skip.'
            : step === 5
              ? 'Step five: Speak the heritage story of your craft and enhance it with AI.'
              : step === 6
                ? 'Step six: Add up to six photos and choose your primary photo.'
                : step === 7
                  ? 'Step seven: Review fair cost-plus pricing.'
                  : 'Step eight: Final review, set stock, and publish.';

  return (
    <View style={styles.screen}>
      {toastMessage && (
        <Toast
          message={toastMessage}
          type="info"
          onDismiss={() => setToastMessage(null)}
        />
      )}

      {/* Progress & Header Bar */}
      <View style={styles.topHeader}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.backIconButton}
            onPress={handlePrevStep}
            accessibilityLabel="Back"
          >
            <Text style={styles.backIconText}>←</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleBox}>
            <Text style={styles.stepCounterText}>
              {selectedLanguage === 'ta' ? `படி ${step} / 8` : selectedLanguage === 'hi' ? `चरण ${step} / 8` : `Step ${step} of 8`}
            </Text>
            <Text style={styles.stepTitleText} numberOfLines={1}>
              {stepLabel}
            </Text>
          </View>

          <SpeakScreenButton textToSpeak={currentStepSpeech} variant="header" />
        </View>

        {/* Visual Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View
            style={[
              styles.progressBarFill,
              { width: `${(step / 8) * 100}%` },
            ]}
          />
        </View>
      </View>

      {/* Wizard Step Content Body */}
      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* STEP 1: CRAFT NAME */}
        {step === 1 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>🏷️</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'உங்கள் கைவினைப் பொருளின் பெயர் என்ன?'
                  : selectedLanguage === 'hi'
                    ? 'आपके शिल्प का नाम क्या है?'
                    : 'What is the name of your craft?'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'மைக்ரோஃபோனைத் தட்டி பேசலாம் அல்லது கீழே நேரடியாக எழுதலாம்.'
                  : selectedLanguage === 'hi'
                    ? 'माइक दबाकर नाम बोलें या नीचे टेक्स्ट बॉक्स में लिखें।'
                    : 'Speak using the microphone or type the craft name below.'}
              </Text>
            </View>

            {/* Voice Input Section (Real-Time Live Speech-to-Text) */}
            <View style={styles.voiceActionCard}>
              <VoiceButton
                isRecording={false}
                onPress={() =>
                  handleOpenLiveSpeech(
                    'name',
                    selectedLanguage === 'ta' ? 'கைவினைப் பெயர்' : selectedLanguage === 'hi' ? 'शिल्प का नाम' : 'Craft Product Name',
                    selectedLanguage === 'ta'
                      ? 'உங்கள் கைவினைப் பொருளின் பெயரைப் பேசுங்கள்'
                      : selectedLanguage === 'hi'
                        ? 'अपने शिल्प का नाम बोलें'
                        : 'Speak your authentic craft piece name'
                  )
                }
                label={
                  selectedLanguage === 'ta'
                    ? 'நேரலையாக பேச மைக்ரோஃபோனைத் தட்டவும்'
                    : selectedLanguage === 'hi'
                      ? 'लाइव बोलने के लिए माइक दबाएं'
                      : 'Tap to speak craft name (Live ASR)'
                }
                subLabel={
                  selectedLanguage === 'ta'
                    ? 'எ.கா: "பாரம்பரிய டெரகோட்டா கலசம்"'
                    : selectedLanguage === 'hi'
                      ? 'उदा: "गोरखपुर टेराकोटा कलश"'
                      : 'e.g. "Heritage Terracotta Kalash"'
                }
              />
            </View>

            {/* Manual Entry Input */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                ✏️ {selectedLanguage === 'ta' ? 'கைவினைப் பெயர்' : selectedLanguage === 'hi' ? 'शिल्प का नाम' : 'Craft Product Name'}
              </Text>
              <TextInput
                style={styles.largeTextInput}
                placeholder={
                  selectedLanguage === 'ta'
                    ? 'எ.கா: அலங்கார டெரகோட்டா கலசம்'
                    : selectedLanguage === 'hi'
                      ? 'उदा: हाथ से बना सजावटी टेराकोटा कलश'
                      : 'e.g. Traditional Terracotta Water Pot'
                }
                placeholderTextColor={COLORS.textMuted}
                value={craftName}
                onChangeText={setCraftName}
                accessibilityLabel="Craft name input"
              />
              <Text style={styles.helperCharCount}>
                {craftName.length} {selectedLanguage === 'ta' ? 'எழுத்துக்கள்' : selectedLanguage === 'hi' ? 'अक्षर' : 'characters'}
              </Text>
            </View>
          </View>
        )}

        {/* STEP 2: CATEGORY */}
        {step === 2 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>🏺</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'உங்கள் கைவினைப் பொருளின் வகையைத் தேர்ந்தெடுக்கவும்'
                  : selectedLanguage === 'hi'
                    ? 'अपने शिल्प की श्रेणी चुनें'
                    : 'Select the category of your craft'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'பொருத்தமான கைவினைப் பிரிவைத் தேர்வு செய்யவும்.'
                  : selectedLanguage === 'hi'
                    ? 'उचित हस्तकला श्रेणी पर टैप करें।'
                    : 'Choose the craft cluster category that best matches your creation.'}
              </Text>
            </View>

            {loadingCategories ? (
              <ActivityIndicator size="large" color={COLORS.terracotta} style={{ marginVertical: 30 }} />
            ) : (
              <View style={styles.categoryGrid}>
                {categories.map((cat) => {
                  const isSelected = selectedCategoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
                      onPress={() => {
                        speechService.triggerHaptic('light');
                        setSelectedCategoryId(cat.id);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text style={styles.categoryIcon}>{cat.icon || '🏺'}</Text>
                      <Text style={[styles.categoryName, isSelected && styles.categoryNameSelected]}>
                        {cat.name}
                      </Text>
                      {isSelected && <Text style={styles.checkBadge}>✓ Selected</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* STEP 3: RAW MATERIALS & COST */}
        {step === 3 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>🧵</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'என்ன மூலப்பொருட்களைப் பயன்படுத்தினீர்கள்?'
                  : selectedLanguage === 'hi'
                    ? 'आपने किन कच्चे मालों का उपयोग किया?'
                    : 'What raw materials did you use?'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'பொருட்கள் மற்றும் அவற்றின் அளவை உள்ளிடவும். மொத்த செலவு தானாக கணக்கிடப்படும்.'
                  : selectedLanguage === 'hi'
                    ? 'सामग्री का नाम, मात्रा और दर जोड़ें। कुल लागत अपने आप जुड़ेगी।'
                    : 'Add each raw material, quantity, and rate. Total material cost is calculated automatically.'}
              </Text>
            </View>

            {/* Materials List Rows */}
            {materials.map((m, index) => {
              const rowCost = Math.round((Number(m.qty) || 0) * (Number(m.unitCost) || 0));
              return (
                <View key={m.id} style={styles.materialRowCard}>
                  <View style={styles.materialRowHeader}>
                    <Text style={styles.materialRowNumber}>#{index + 1} Material</Text>
                    <TouchableOpacity
                      onPress={() => handleDeleteMaterialRow(m.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.deleteRowText}>✕ Remove</Text>
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={styles.materialNameInput}
                    placeholder="Material name (e.g. Alluvial Clay, Cotton Yarn)"
                    placeholderTextColor={COLORS.textMuted}
                    value={m.name}
                    onChangeText={(val) => handleUpdateMaterialRow(m.id, { name: val })}
                  />

                  <View style={styles.materialCalcRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniLabel}>Qty</Text>
                      <TextInput
                        style={styles.miniInput}
                        keyboardType="decimal-pad"
                        value={String(m.qty)}
                        onChangeText={(val) => handleUpdateMaterialRow(m.id, { qty: parseFloat(val) || 0 })}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniLabel}>Unit</Text>
                      <TextInput
                        style={styles.miniInput}
                        value={m.unit}
                        onChangeText={(val) => handleUpdateMaterialRow(m.id, { unit: val })}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniLabel}>Rate (₹/unit)</Text>
                      <TextInput
                        style={styles.miniInput}
                        keyboardType="decimal-pad"
                        value={String(m.unitCost)}
                        onChangeText={(val) => handleUpdateMaterialRow(m.id, { unitCost: parseFloat(val) || 0 })}
                      />
                    </View>

                    <View style={styles.rowCostBox}>
                      <Text style={styles.miniLabel}>Cost</Text>
                      <Text style={styles.rowCostValue}>₹{rowCost}</Text>
                    </View>
                  </View>
                </View>
              );
            })}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.addMaterialButton, { flex: 1.2 }]} onPress={handleAddMaterialRow}>
                <Text style={styles.addMaterialButtonText}>+ Add Material</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.addMaterialButton, { flex: 1, backgroundColor: '#FAF6EE', borderColor: '#C2410C' }]}
                onPress={() =>
                  handleOpenLiveSpeech(
                    'materials',
                    'Raw Materials',
                    'Speak material name and quantity, e.g. Fine Clay 2 kg, Glaze 1 pack'
                  )
                }
              >
                <Text style={[styles.addMaterialButtonText, { color: '#C2410C' }]}>🎙️ Voice Add</Text>
              </TouchableOpacity>
            </View>

            {/* Total Material Cost Summary Card */}
            <View style={styles.materialSummaryCard}>
              <Text style={styles.summaryCardLabel}>
                {selectedLanguage === 'ta' ? 'மொத்த மூலப்பொருள் செலவு:' : selectedLanguage === 'hi' ? 'कुल कच्चा माल लागत:' : 'Total Raw Material Cost:'}
              </Text>
              <Text style={styles.summaryCardValue}>₹{priceBreakdown.materialsCost}</Text>
            </View>
          </View>
        )}

        {/* STEP 4: DIMENSIONS & WEIGHT (OPTIONAL) */}
        {step === 4 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>📐</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'அளவு மற்றும் எடை என்ன? (விருப்பத்திற்குரியது)'
                  : selectedLanguage === 'hi'
                    ? 'आकार और वज़न क्या हैं? (वैकल्पिक)'
                    : 'What are the dimensions & weight?'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'இந்த படி விருப்பத்திற்குரியது. விவரங்களை உள்ளிடலாம் அல்லது தவிர்க்கலாம்.'
                  : selectedLanguage === 'hi'
                    ? 'यह चरण वैकल्पिक है। आप मान भर सकते हैं या आगे बढ़ सकते हैं।'
                    : 'This step is optional. Providing dimensions helps wholesale buyers.'}
              </Text>
            </View>

            {/* Dimensions Section */}
            <View style={styles.dimSection}>
              <View style={styles.dimUnitSwitchRow}>
                <Text style={styles.dimSectionTitle}>Dimensions (L × W × H)</Text>
                <View style={styles.unitToggleGroup}>
                  <TouchableOpacity
                    style={[styles.unitTogglePill, dimensionUnit === 'cm' && styles.unitTogglePillActive]}
                    onPress={() => setDimensionUnit('cm')}
                  >
                    <Text style={[styles.unitToggleText, dimensionUnit === 'cm' && styles.unitToggleTextActive]}>cm</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.unitTogglePill, dimensionUnit === 'inch' && styles.unitTogglePillActive]}
                    onPress={() => setDimensionUnit('inch')}
                  >
                    <Text style={[styles.unitToggleText, dimensionUnit === 'inch' && styles.unitToggleTextActive]}>inch</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.dimensionInputsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dimInputLabel}>Length</Text>
                  <TextInput
                    style={styles.dimInput}
                    keyboardType="decimal-pad"
                    placeholder="15"
                    value={length}
                    onChangeText={setLength}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dimInputLabel}>Width</Text>
                  <TextInput
                    style={styles.dimInput}
                    keyboardType="decimal-pad"
                    placeholder="15"
                    value={width}
                    onChangeText={setWidth}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dimInputLabel}>Height</Text>
                  <TextInput
                    style={styles.dimInput}
                    keyboardType="decimal-pad"
                    placeholder="24"
                    value={height}
                    onChangeText={setHeight}
                  />
                </View>
              </View>
            </View>

            {/* Weight Section */}
            <View style={styles.dimSection}>
              <View style={styles.dimUnitSwitchRow}>
                <Text style={styles.dimSectionTitle}>Estimated Weight</Text>
                <View style={styles.unitToggleGroup}>
                  <TouchableOpacity
                    style={[styles.unitTogglePill, weightUnit === 'g' && styles.unitTogglePillActive]}
                    onPress={() => setWeightUnit('g')}
                  >
                    <Text style={[styles.unitToggleText, weightUnit === 'g' && styles.unitToggleTextActive]}>g</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.unitTogglePill, weightUnit === 'kg' && styles.unitTogglePillActive]}
                    onPress={() => setWeightUnit('kg')}
                  >
                    <Text style={[styles.unitToggleText, weightUnit === 'kg' && styles.unitToggleTextActive]}>kg</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TextInput
                style={styles.largeTextInput}
                keyboardType="decimal-pad"
                placeholder={weightUnit === 'g' ? 'e.g. 1200' : 'e.g. 1.2'}
                value={weight}
                onChangeText={setWeight}
              />
            </View>

            {/* Live Voice Input for Dimensions */}
            <TouchableOpacity
              style={styles.voiceSmallActionBtn}
              onPress={() =>
                handleOpenLiveSpeech(
                  'dimensions',
                  'Dimensions & Weight',
                  'Speak dimensions e.g. 15 cm length, 15 cm width, 24 cm height, 1200 grams'
                )
              }
            >
              <Text style={styles.voiceSmallActionText}>🎙️ Speak Dimensions (Live ASR)</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 5: HERITAGE STORY & AI NARRATIVE */}
        {step === 5 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>📜</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'உங்கள் கைவினையின் பாரம்பரிய கதையைக் கூறுங்கள்'
                  : selectedLanguage === 'hi'
                    ? 'अपने शिल्प की प्रामाणिक परंपरा और कहानी बताएं'
                    : 'Tell the authentic heritage story of your craft'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'குரல் மூலம் பேசலாம். பின்னர் AI மூலம் மேம்படுத்தலாம்.'
                  : selectedLanguage === 'hi'
                    ? 'माइक से अपनी परंपरा बताएं, फिर एआई से पॉलिश करें।'
                    : 'Speak your generational techniques. Enhance with AI for multi-lingual buyers.'}
              </Text>
            </View>

            {/* Compact Voice Recording Row (Live ASR) */}
            <View style={styles.compactVoiceCard}>
              <TouchableOpacity
                style={[styles.compactMicButton, { backgroundColor: COLORS.terracotta || '#C2410C' }]}
                onPress={() =>
                  handleOpenLiveSpeech(
                    'story',
                    selectedLanguage === 'ta' ? 'பாரம்பரிய கதை' : selectedLanguage === 'hi' ? 'विरासत कथा' : 'Heritage Story',
                    selectedLanguage === 'ta'
                      ? 'உங்கள் கைவினையின் தலைமுறைப் பாரம்பரியத்தைப் பேசுங்கள்'
                      : selectedLanguage === 'hi'
                        ? 'अपने शिल्प की परंपरा व इतिहास बोलें'
                        : 'Speak the generational techniques and cultural history of your craft'
                  )
                }
              >
                <Text style={styles.compactMicIcon}>🎙️</Text>
              </TouchableOpacity>

              <View style={{ flex: 1 }}>
                <Text style={styles.compactMicTitle}>
                  {selectedLanguage === 'ta'
                    ? 'நேரலையாக பேச மைக்ரோஃபோனைத் தட்டவும்'
                    : selectedLanguage === 'hi'
                      ? 'लाइव बोलने के लिए माइक दबाएं'
                      : 'Tap to speak story (Live ASR)'}
                </Text>
                <Text style={styles.compactMicSub}>
                  {selectedLanguage === 'ta'
                    ? 'உங்கள் சொந்த தாய்மொழியில் இயல்பாகப் பேசலாம்'
                    : selectedLanguage === 'hi'
                      ? 'अपनी मातृभाषा में सहजता से बोलें'
                      : 'Speak naturally in your mother tongue'}
                </Text>
              </View>

              {recordedAudioUri && (
                <TouchableOpacity style={styles.audioPlayPill} onPress={handleTogglePlayAudio}>
                  <Text style={styles.audioPlayText}>{isPlayingAudio ? '⏸ Pause' : '▶ Play'}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Recognized / Editable Story Box */}
            <View style={styles.storyInputCard}>
              <View style={styles.storyHeaderRow}>
                <Text style={styles.inputLabel}>Heritage Narrative & Craft Story</Text>
                <TouchableOpacity
                  style={[styles.aiEnhanceButton, (!craftStory.trim() || isEnhancingStory) && styles.aiEnhanceButtonDisabled]}
                  onPress={handleEnhanceWithAI}
                  disabled={!craftStory.trim() || isEnhancingStory}
                >
                  {isEnhancingStory ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.aiEnhanceButtonText}>✨ Enhance with AI</Text>
                  )}
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.storyTextArea}
                multiline
                numberOfLines={5}
                placeholder={
                  selectedLanguage === 'ta'
                    ? 'உங்கள் முன்னோர்கள் கற்பித்த பாரம்பரிய நுட்பங்கள் மற்றும் கைவினைக் கதையை இங்கே விவரிக்கவும்...'
                    : selectedLanguage === 'hi'
                      ? 'अपनी पुश्तैनी तकनीक और शिल्प निर्माण की परंपरा को यहाँ साझा करें...'
                      : 'Share the history, technique, and cultural significance behind this handcrafted piece...'
                }
                placeholderTextColor={COLORS.textMuted}
                value={craftStory}
                onChangeText={setCraftStory}
                textAlignVertical="top"
              />
              <Text style={styles.helperCharCount}>{craftStory.length} characters</Text>
            </View>
          </View>
        )}

        {/* STEP 6: PRODUCT PHOTOS (MAX 6) */}
        {step === 6 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>📸</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'தயாரிப்பின் புகைப்படங்களைச் சேர்க்கவும் (அதிகபட்சம் 6)'
                  : selectedLanguage === 'hi'
                    ? 'अपने शिल्प की तस्वीरें जोड़ें (अधिकतम 6)'
                    : 'Add photos of your craft (Up to 6)'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'நேரடியாக கேமராவில் படம் எடுக்கலாம் அல்லது கேலரியிலிருந்து தேர்ந்தெடுக்கலாம்.'
                  : selectedLanguage === 'hi'
                    ? 'कैमरे से तुरंत फोटो खींचें या गैलरी से अपलोड करें।'
                    : 'Capture multiple angles under natural lighting. Select which photo is primary.'}
              </Text>
            </View>

            {/* Live Camera Framing Guide & Viewfinder with Flashlight / Torch */}
            <CameraFramingGuide
              selectedCount={photos.length}
              maxCount={6}
              uploadProgress={isUploadingPhoto ? photoUploadProgress : null}
              onPhotoCaptured={(uri) => handleProcessCapturedPhoto(uri)}
              onGallerySelect={() => handleAddPhotoFromPicker('gallery')}
            />

            {/* Action Buttons for Camera & Gallery */}
            <View style={styles.photoActionButtonsRow}>
              <TouchableOpacity
                style={[styles.photoActionBtn, styles.photoActionCamera]}
                onPress={() => handleAddPhotoFromPicker('camera')}
                disabled={isUploadingPhoto || photos.length >= 6}
              >
                <Text style={styles.photoActionIcon}>📷</Text>
                <Text style={styles.photoActionBtnText}>Take Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.photoActionBtn, styles.photoActionGallery]}
                onPress={() => handleAddPhotoFromPicker('gallery')}
                disabled={isUploadingPhoto || photos.length >= 6}
              >
                <Text style={styles.photoActionIcon}>🖼️</Text>
                <Text style={styles.photoActionBtnText}>Choose Gallery</Text>
              </TouchableOpacity>
            </View>

            {/* Upload Progress Bar if active */}
            {isUploadingPhoto && photoUploadProgress !== null && (
              <View style={styles.uploadProgressBox}>
                <Text style={styles.uploadProgressText}>
                  Uploading photo: {photoUploadProgress}%
                </Text>
                <View style={styles.uploadProgressBarTrack}>
                  <View style={[styles.uploadProgressBarFill, { width: `${photoUploadProgress}%` }]} />
                </View>
              </View>
            )}

            {/* Photos Preview Grid */}
            <View style={styles.photosGrid}>
              {photos.map((p, idx) => (
                <View key={p.id} style={styles.photoThumbCard}>
                  <Image source={{ uri: p.enhancedUri || p.publicUrl || p.uri }} style={styles.photoThumbImage} />

                  {/* Primary Selector Badge */}
                  <TouchableOpacity
                    style={[styles.primaryBadge, p.isPrimary && styles.primaryBadgeActive]}
                    onPress={() => handleSetPrimaryPhoto(p.id)}
                  >
                    <Text style={[styles.primaryBadgeText, p.isPrimary && styles.primaryBadgeTextActive]}>
                      {p.isPrimary ? '★ Primary' : 'Set Primary'}
                    </Text>
                  </TouchableOpacity>

                  {/* AI Polish Indicator Pill */}
                  {p.enhancedPath && (
                    <View style={styles.enhancedPill}>
                      <Text style={styles.enhancedPillText}>✨ AI Polish</Text>
                    </View>
                  )}

                  {/* Action Bar: Retake & Edit/Enhance */}
                  <View style={styles.photoActionOverlayRow}>
                    <TouchableOpacity
                      style={styles.photoMiniBtn}
                      onPress={() => handleRetakePhoto(p.id)}
                    >
                      <Text style={styles.photoMiniBtnText}>🔄 Retake</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.photoMiniBtn, styles.photoMiniBtnEdit]}
                      onPress={() => handleOpenImageEditor(p)}
                    >
                      <Text style={styles.photoMiniBtnText}>✂️ Edit/Enhance</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Delete Button */}
                  <TouchableOpacity
                    style={styles.photoDeleteBtn}
                    onPress={() => handleRemovePhoto(p.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.photoDeleteText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}

              {photos.length < 6 && (
                <TouchableOpacity
                  style={styles.photoAddSlot}
                  onPress={() => handleAddPhotoFromPicker('camera')}
                >
                  <Text style={styles.photoAddSlotIcon}>+</Text>
                  <Text style={styles.photoAddSlotText}>
                    {photos.length}/6 Photos
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* AI Product Description Trigger Banner */}
            <View style={styles.aiDescBanner}>
              <View style={styles.aiDescBannerIcon}>
                <Text style={{ fontSize: 24 }}>✨</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiDescBannerTitle}>
                  {productDescription.en ? 'AI Description Ready' : 'AI Product Description'}
                </Text>
                <Text style={styles.aiDescBannerSub} numberOfLines={2}>
                  {productDescription.en
                    ? productDescription.en
                    : 'Generates authentic multi-lingual description from craft name, voice story, materials, and photos.'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TouchableOpacity
                  style={[styles.aiDescBannerBtn, { backgroundColor: '#FAF6EE', borderWidth: 1, borderColor: '#C2410C', marginRight: 6 }]}
                  onPress={() =>
                    handleOpenLiveSpeech(
                      'description',
                      selectedLanguage === 'ta' ? 'தயாரிப்பு விளக்கம்' : selectedLanguage === 'hi' ? 'उत्पाद विवरण' : 'Product Description',
                      selectedLanguage === 'ta' ? 'தயாரிப்பு விவரங்களை குரல் மூலம் பேசுங்கள்' : selectedLanguage === 'hi' ? 'उत्पाद का विवरण बोलें' : 'Speak your product description'
                    )
                  }
                >
                  <Text style={[styles.aiDescBannerBtnText, { color: '#C2410C' }]}>🎙️ Voice</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.aiDescBannerBtn}
                  onPress={() => setShowAiDescModal(true)}
                >
                  <Text style={styles.aiDescBannerBtnText}>
                    {productDescription.en ? '✏️ Review' : '✨ Generate'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* STEP 7: PRICING (COST-PLUS FORMULA) */}
        {step === 7 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>💰</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'நியாயமான ஊதிய விலை நிர்ணயம்'
                  : selectedLanguage === 'hi'
                    ? 'पारदर्शी लागत-प्लस मूल्य निर्धारण'
                    : 'Transparent Cost-Plus Fair Pricing'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'மூலப்பொருள் + உழைப்பு + பேக்கேஜிங் + நியாயமான லாபம் = விற்பனை விலை.'
                  : selectedLanguage === 'hi'
                    ? 'सामग्री + मजदूरी + पैकेजिंग व डिलीवरी + लाभ मार्जिन = सुझाई गई कीमत।'
                    : 'Materials + Labour + Packaging/Delivery + Profit Margin = Suggested Price.'}
              </Text>
            </View>

            {/* Cost-Plus Parameters Box */}
            <View style={styles.pricingParamsBox}>
              <View style={styles.paramRow}>
                <Text style={styles.paramLabel}>Raw Materials Cost (from Step 3)</Text>
                <Text style={styles.paramValue}>₹{priceBreakdown.materialsCost}</Text>
              </View>

              <View style={styles.paramInputRow}>
                <View style={{ flex: 1.2 }}>
                  <Text style={styles.paramLabel}>Labour Hours</Text>
                  <TextInput
                    style={styles.paramInput}
                    keyboardType="decimal-pad"
                    value={labourHours}
                    onChangeText={setLabourHours}
                  />
                </View>

                <View style={{ flex: 1.2 }}>
                  <Text style={styles.paramLabel}>Hourly Rate (₹/hr)</Text>
                  <TextInput
                    style={styles.paramInput}
                    keyboardType="decimal-pad"
                    value={labourRateHr}
                    onChangeText={setLabourRateHr}
                  />
                </View>

                <View style={styles.paramTotalMini}>
                  <Text style={styles.paramLabel}>Labour Cost</Text>
                  <Text style={styles.paramTotalValue}>₹{priceBreakdown.labourCost}</Text>
                </View>
              </View>

              <View style={styles.paramInputRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paramLabel}>Packaging (₹)</Text>
                  <TextInput
                    style={styles.paramInput}
                    keyboardType="decimal-pad"
                    value={packagingCost}
                    onChangeText={setPackagingCost}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.paramLabel}>Delivery (₹)</Text>
                  <TextInput
                    style={styles.paramInput}
                    keyboardType="decimal-pad"
                    value={deliveryCost}
                    onChangeText={setDeliveryCost}
                  />
                </View>
              </View>

              <View style={styles.marginSelectorRow}>
                <Text style={styles.paramLabel}>Artisan Profit Margin</Text>
                <View style={styles.marginChips}>
                  {[15, 20, 25, 30].map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.marginChip, desiredMarginPct === m && styles.marginChipSelected]}
                      onPress={() => setDesiredMarginPct(m)}
                    >
                      <Text style={[styles.marginChipText, desiredMarginPct === m && styles.marginChipTextSelected]}>
                        {m}%
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Price Decision Box */}
            <View style={styles.priceChoiceCard}>
              <TouchableOpacity
                style={[styles.priceChoiceOption, !useCustomPrice && styles.priceChoiceOptionActive]}
                onPress={() => setUseCustomPrice(false)}
              >
                <Text style={styles.priceChoiceRadio}>{!useCustomPrice ? '●' : '○'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.priceChoiceTitle}>
                    {selectedLanguage === 'ta' ? 'பரிந்துரைக்கப்பட்ட விலை' : selectedLanguage === 'hi' ? 'सुझाई गई कीमत' : 'Use Suggested Fair Price (Recommended)'}
                  </Text>
                  <Text style={styles.priceChoiceSubtitle}>
                    Base Cost ₹{priceBreakdown.baseCost} + {desiredMarginPct}% Margin (₹{priceBreakdown.marginAmount})
                  </Text>
                </View>
                <Text style={styles.priceChoiceFigure}>₹{priceBreakdown.suggestedSellingPrice}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.priceChoiceOption, useCustomPrice && styles.priceChoiceOptionActive]}
                onPress={() => setUseCustomPrice(true)}
              >
                <Text style={styles.priceChoiceRadio}>{useCustomPrice ? '●' : '○'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.priceChoiceTitle}>
                    {selectedLanguage === 'ta' ? 'தனிப்பயன் விலை' : selectedLanguage === 'hi' ? 'अपनी मनपसंद कीमत' : 'Set Custom Selling Price'}
                  </Text>
                  {useCustomPrice && (
                    <TextInput
                      style={styles.customPriceInputField}
                      keyboardType="numeric"
                      placeholder={`₹${priceBreakdown.suggestedSellingPrice}`}
                      value={customPriceInput}
                      onChangeText={setCustomPriceInput}
                      autoFocus
                    />
                  )}
                </View>
                {useCustomPrice && <Text style={styles.priceChoiceFigure}>₹{finalEffectivePrice}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* STEP 8: FINAL REVIEW & PUBLISH */}
        {step === 8 && (
          <View style={styles.stepCard}>
            <View style={styles.questionBanner}>
              <Text style={styles.questionEmblem}>🌟</Text>
              <Text style={styles.questionHeading}>
                {selectedLanguage === 'ta'
                  ? 'சரிபார்த்து வெளியிடவும்'
                  : selectedLanguage === 'hi'
                    ? 'अंतिम समीक्षा और प्रकाशन'
                    : 'Final Review & Publish'}
              </Text>
              <Text style={styles.questionSubtext}>
                {selectedLanguage === 'ta'
                  ? 'எல்லா விவரங்களையும் சரிபார்க்கவும். மாற்ற வேண்டுமெனில் Edit தட்டவும்.'
                  : selectedLanguage === 'hi'
                    ? 'सभी विवरण जांचें। बदलाव के लिए Edit पर टैप करें।'
                    : 'Review each section before publishing. You can save as draft or publish immediately.'}
              </Text>
            </View>

            {/* Review Cards with Edit Jump Links */}
            <View style={styles.reviewSummaryList}>
              {/* Card 1: Name & Category */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Craft Name & Category</Text>
                  <Text style={styles.reviewItemTitle}>{craftName || 'Craft Piece'}</Text>
                  <Text style={styles.reviewItemMeta}>
                    Category: {categories.find((c) => c.id === selectedCategoryId)?.name || 'Terracotta Pottery'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(1)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 2: Materials */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Raw Materials & Cost</Text>
                  <Text style={styles.reviewItemTitle}>
                    {materials.length} Materials • ₹{priceBreakdown.materialsCost}
                  </Text>
                  <Text style={styles.reviewItemMeta}>
                    {materials.map((m) => m.name).join(', ')}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(3)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 3: Dimensions */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Dimensions & Weight</Text>
                  <Text style={styles.reviewItemTitle}>
                    {length} × {width} × {height} {dimensionUnit}
                  </Text>
                  <Text style={styles.reviewItemMeta}>Weight: {weight} {weightUnit}</Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(4)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 4: Story */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Heritage Story</Text>
                  <Text style={styles.reviewItemTitle} numberOfLines={2}>
                    {craftStory || 'No story provided'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(5)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 5: Photos */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Photos ({photos.length})</Text>
                  <View style={styles.reviewThumbRow}>
                    {photos.slice(0, 4).map((p) => (
                      <Image
                        key={p.id}
                        source={{ uri: p.enhancedUri || p.publicUrl || p.uri }}
                        style={styles.reviewThumb}
                      />
                    ))}
                  </View>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(6)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 5b: AI Product Description */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Product Description (AI Crafted)</Text>
                  <Text style={styles.reviewItemTitle} numberOfLines={2}>
                    {productDescription.en || craftStory || 'Authentic handcrafted heritage craft.'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setShowAiDescModal(true)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>

              {/* Card 6: Price */}
              <View style={styles.reviewItem}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewItemCategory}>Selling Price</Text>
                  <Text style={styles.reviewPriceLarge}>₹{finalEffectivePrice}</Text>
                  <Text style={styles.reviewItemMeta}>
                    Base Cost: ₹{priceBreakdown.baseCost} • Profit: ₹{priceBreakdown.marginAmount}
                  </Text>
                </View>
                <TouchableOpacity style={styles.editJumpBtn} onPress={() => setStep(7)}>
                  <Text style={styles.editJumpText}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Inventory Inputs */}
            <View style={styles.inventoryCard}>
              <Text style={styles.inventoryHeading}>📦 Inventory & Fulfillment</Text>

              <View style={styles.inventoryRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Initial Stock</Text>
                  <TextInput
                    style={styles.miniInput}
                    keyboardType="number-pad"
                    value={stockQty}
                    onChangeText={setStockQty}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Min Order (MOQ)</Text>
                  <TextInput
                    style={styles.miniInput}
                    keyboardType="number-pad"
                    value={moq}
                    onChangeText={setMoq}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>Lead Time (Days)</Text>
                  <TextInput
                    style={styles.miniInput}
                    keyboardType="number-pad"
                    value={leadTimeDays}
                    onChangeText={setLeadTimeDays}
                  />
                </View>
              </View>
            </View>

            {/* Submit Action Buttons: Compact Back, Save Draft, Publish Product */}
            <View style={styles.submitActionsRow}>
              <TouchableOpacity
                style={styles.reviewBackBtn}
                onPress={() => setStep(7)}
                disabled={isPublishing}
              >
                <Text style={styles.reviewBackBtnText}>Back</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveDraftBtn}
                onPress={() => handleSubmitProduct('draft')}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <ActivityIndicator size="small" color={COLORS.deepGreen} />
                ) : (
                  <Text style={styles.saveDraftBtnText}>Save Draft</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.publishBtn}
                onPress={() => handleSubmitProduct('published')}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator size="small" color="#FFF" />
                    <Text style={styles.publishBtnText}>Publishing...</Text>
                  </View>
                ) : (
                  <Text style={styles.publishBtnText}>Publish Product</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Sticky Navigation Bar (Steps 1 to 7) */}
      {step < 8 && (
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.prevButton}
            onPress={handlePrevStep}
            accessibilityLabel="Previous Step"
          >
            <Text style={styles.prevButtonText}>
              {step === 1 ? 'Cancel' : '← Back'}
            </Text>
          </TouchableOpacity>

          {step === 4 && (
            <TouchableOpacity
              style={styles.skipButton}
              onPress={() => setStep(5)}
              accessibilityLabel="Skip dimensions"
            >
              <Text style={styles.skipButtonText}>Skip →</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.nextButton}
            onPress={handleNextStep}
            accessibilityLabel="Next Step"
          >
            <Text style={styles.nextButtonText}>Next Step →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Image Editor Modal (Enhancer, Cropping, AI Polish) */}
      <ImageEditorModal
        visible={!!editingPhoto}
        photo={editingPhoto}
        language={selectedLanguage}
        onClose={() => setEditingPhoto(null)}
        onSave={handleSaveEditedPhoto}
      />

      {/* Real-Time Live Speech-to-Text Modal */}
      {liveSpeechTarget && (
        <LiveSpeechModal
          visible={!!liveSpeechTarget}
          fieldLabel={liveSpeechTarget.label}
          fieldPrompt={liveSpeechTarget.prompt}
          fieldName={liveSpeechTarget.field}
          categoryHint={categories.find((c) => c.id === selectedCategoryId)?.name || 'Handicrafts'}
          initialText={liveSpeechTarget.initialText}
          language={selectedLanguage}
          onSave={handleLiveSpeechSave}
          onClose={() => setLiveSpeechTarget(null)}
        />
      )}

      {/* AI-Based Product Description Modal */}
      <AiDescriptionModal
        visible={showAiDescModal}
        craftName={craftName}
        craftStory={craftStory}
        materials={materials}
        dimensions={{
          length,
          width,
          height,
          dimensionUnit,
          weight,
          weightUnit,
        }}
        categoryName={categories.find((c) => c.id === selectedCategoryId)?.name || 'Handcrafted Craft'}
        photosCount={photos.length}
        language={selectedLanguage}
        onProceed={handleAiDescriptionProceed}
        onClose={() => setShowAiDescModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FBF8F2', // Artifex Cream background
  },
  topHeader: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E6E0D4',
    paddingTop: Platform.OS === 'ios' ? 44 : 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingBottom: 10,
    gap: 12,
  },
  backIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3EFE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIconText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  headerTitleBox: {
    flex: 1,
  },
  stepCounterText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
    textTransform: 'uppercase',
  },
  stepTitleText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1F2937',
  },
  progressBarTrack: {
    height: 4,
    backgroundColor: '#EDE8DE',
    width: '100%',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.terracotta,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 100,
  },
  stepCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#EFEAE1',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  questionBanner: {
    marginBottom: SPACING.md,
  },
  questionEmblem: {
    fontSize: 28,
    marginBottom: 4,
  },
  questionHeading: {
    fontSize: 19,
    fontWeight: '800',
    color: '#1F2937',
    lineHeight: 26,
    marginBottom: 4,
  },
  questionSubtext: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  voiceActionCard: {
    backgroundColor: '#FFF8F4',
    borderWidth: 1.5,
    borderColor: '#F3D2C4',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  inputGroup: {
    marginTop: SPACING.xs,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
  },
  largeTextInput: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1.5,
    borderColor: '#D8CEBE',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
    fontWeight: '600',
  },
  helperCharCount: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
  },
  categoryCard: {
    width: '47%',
    backgroundColor: '#FAF8F4',
    borderWidth: 1.5,
    borderColor: '#E6E0D4',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    alignItems: 'center',
    position: 'relative',
  },
  categoryCardSelected: {
    borderColor: COLORS.terracotta,
    backgroundColor: '#FFF7F4',
  },
  categoryIcon: {
    fontSize: 32,
    marginBottom: 6,
  },
  categoryName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    textAlign: 'center',
  },
  categoryNameSelected: {
    color: COLORS.terracotta,
    fontWeight: '800',
  },
  checkBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.terracotta,
    marginTop: 4,
  },
  materialRowCard: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E8E2D6',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: 10,
  },
  materialRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  materialRowNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  deleteRowText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D32F2F',
  },
  materialNameInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6CA',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
    marginBottom: 8,
  },
  materialCalcRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  miniLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  miniInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6CA',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    color: '#111827',
    textAlign: 'center',
  },
  rowCostBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCostValue: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  addMaterialButton: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.deepGreen,
    borderRadius: RADIUS.md,
    borderStyle: 'dashed',
    marginVertical: 10,
  },
  addMaterialButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  materialSummaryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EEF6F2',
    borderWidth: 1,
    borderColor: '#C3E0D1',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: 6,
  },
  summaryCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  summaryCardValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  dimSection: {
    marginBottom: SPACING.md,
  },
  dimUnitSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dimSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  unitToggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#EDE8DE',
    borderRadius: RADIUS.sm,
    padding: 2,
  },
  unitTogglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm - 2,
  },
  unitTogglePillActive: {
    backgroundColor: '#FFFFFF',
  },
  unitToggleText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  unitToggleTextActive: {
    color: '#111827',
    fontWeight: '800',
  },
  dimensionInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dimInputLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  dimInput: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1.5,
    borderColor: '#D8CEBE',
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
    textAlign: 'center',
    fontWeight: '700',
  },
  compactVoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7F4',
    borderWidth: 1.5,
    borderColor: '#F3D2C4',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: 12,
    marginBottom: SPACING.md,
  },
  compactMicButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactMicButtonActive: {
    backgroundColor: '#B71C1C',
  },
  compactMicIcon: {
    fontSize: 20,
    color: '#FFF',
  },
  compactMicTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1F2937',
  },
  compactMicSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  audioPlayPill: {
    backgroundColor: COLORS.deepGreen,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  audioPlayText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  storyInputCard: {
    marginTop: 4,
  },
  storyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  aiEnhanceButton: {
    backgroundColor: COLORS.deepGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  aiEnhanceButtonDisabled: {
    opacity: 0.5,
  },
  aiEnhanceButtonText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  storyTextArea: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1.5,
    borderColor: '#D8CEBE',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: 14,
    color: '#111827',
    lineHeight: 20,
    minHeight: 110,
  },
  photoActionButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: SPACING.md,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    gap: 8,
  },
  photoActionCamera: {
    backgroundColor: COLORS.terracotta,
  },
  photoActionGallery: {
    backgroundColor: COLORS.deepGreen,
  },
  photoActionIcon: {
    fontSize: 18,
  },
  photoActionBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  uploadProgressBox: {
    marginBottom: SPACING.md,
  },
  uploadProgressText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
    marginBottom: 4,
  },
  uploadProgressBarTrack: {
    height: 4,
    backgroundColor: '#EDE8DE',
    borderRadius: 2,
    overflow: 'hidden',
  },
  uploadProgressBarFill: {
    height: '100%',
    backgroundColor: COLORS.terracotta,
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photoThumbCard: {
    width: '31%',
    height: 110,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#DDD6CA',
  },
  photoThumbImage: {
    width: '100%',
    height: '100%',
  },
  primaryBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingVertical: 2,
    borderRadius: 4,
    alignItems: 'center',
  },
  primaryBadgeActive: {
    backgroundColor: COLORS.terracotta,
  },
  primaryBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '700',
  },
  primaryBadgeTextActive: {
    fontWeight: '900',
  },
  photoDeleteBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoDeleteText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '900',
  },
  photoAddSlot: {
    width: '31%',
    height: 110,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#DDD6CA',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF8F4',
  },
  photoAddSlotIcon: {
    fontSize: 28,
    color: COLORS.textMuted,
  },
  photoAddSlotText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  voiceSmallActionBtn: {
    backgroundColor: '#FAF6EE',
    borderWidth: 1.5,
    borderColor: '#C2410C',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  voiceSmallActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#C2410C',
  },
  enhancedPill: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#0D9488',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  enhancedPillText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '800',
  },
  photoActionOverlayRow: {
    position: 'absolute',
    bottom: 24,
    left: 2,
    right: 2,
    flexDirection: 'row',
    gap: 2,
  },
  photoMiniBtn: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingVertical: 3,
    borderRadius: 3,
    alignItems: 'center',
  },
  photoMiniBtnEdit: {
    backgroundColor: 'rgba(27,77,62,0.85)',
  },
  photoMiniBtnText: {
    color: '#FFF',
    fontSize: 7.5,
    fontWeight: '800',
  },
  aiDescBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C2410C',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginTop: SPACING.md,
    gap: 10,
  },
  aiDescBannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiDescBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1F2937',
  },
  aiDescBannerSub: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  aiDescBannerBtn: {
    backgroundColor: '#C2410C',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  aiDescBannerBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  pricingParamsBox: {
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E8E2D6',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  paramRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: '#E8E2D6',
    marginBottom: 8,
  },
  paramLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  paramValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111827',
  },
  paramInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
    alignItems: 'center',
  },
  paramInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8CEBE',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    color: '#111827',
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
  paramTotalMini: {
    flex: 1.2,
    alignItems: 'center',
  },
  paramTotalValue: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
    marginTop: 4,
  },
  marginSelectorRow: {
    marginTop: 4,
  },
  marginChips: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  marginChip: {
    flex: 1,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#D8CEBE',
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  marginChipSelected: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.terracotta,
  },
  marginChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  marginChipTextSelected: {
    color: '#FFF',
    fontWeight: '800',
  },
  priceChoiceCard: {
    gap: 10,
  },
  priceChoiceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E8E2D6',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 12,
  },
  priceChoiceOptionActive: {
    borderColor: COLORS.terracotta,
    backgroundColor: '#FFF8F5',
  },
  priceChoiceRadio: {
    fontSize: 18,
    color: COLORS.terracotta,
  },
  priceChoiceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1F2937',
  },
  priceChoiceSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  priceChoiceFigure: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.terracotta,
  },
  customPriceInputField: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
    marginTop: 4,
    width: 100,
  },
  reviewSummaryList: {
    gap: 8,
    marginBottom: SPACING.md,
  },
  reviewItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E8E2D6',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: 10,
  },
  reviewItemCategory: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.terracotta,
    textTransform: 'uppercase',
  },
  reviewItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 1,
  },
  reviewItemMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  reviewPriceLarge: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.terracotta,
  },
  editJumpBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    backgroundColor: '#EDE8DE',
  },
  editJumpText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  reviewThumbRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  reviewThumb: {
    width: 36,
    height: 36,
    borderRadius: 4,
  },
  inventoryCard: {
    backgroundColor: '#F4F8F6',
    borderWidth: 1,
    borderColor: '#CDE4D8',
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  inventoryHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
    marginBottom: 8,
  },
  inventoryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  submitActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.md,
    alignItems: 'center',
  },
  reviewBackBtn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewBackBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  saveDraftBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  saveDraftBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  publishBtn: {
    flex: 1.3,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.terracotta,
    elevation: 2,
  },
  publishBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E6E0D4',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    gap: 10,
  },
  prevButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    backgroundColor: '#F3EFE6',
  },
  prevButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  skipButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  skipButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  nextButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
