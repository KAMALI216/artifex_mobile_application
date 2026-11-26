import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { apiClient } from '@/services/api';

export interface AiDescriptionModalProps {
  visible: boolean;
  craftName: string;
  craftStory: string;
  materials: { name: string; qty: number; unit: string }[];
  dimensions: {
    length: string;
    width: string;
    height: string;
    dimensionUnit: string;
    weight: string;
    weightUnit: string;
  };
  categoryName?: string;
  photosCount?: number;
  language?: string;
  onProceed: (description: { en: string; hi: string; ta: string }) => void;
  onClose: () => void;
}

// In-memory input hash cache to eliminate redundant AI calls
const descriptionCache = new Map<
  string,
  { en: string; hi: string; ta: string; isFallback: boolean }
>();

export const AiDescriptionModal: React.FC<AiDescriptionModalProps> = ({
  visible,
  craftName,
  craftStory,
  materials,
  dimensions,
  categoryName = 'Handcrafted Item',
  photosCount = 1,
  language = 'en',
  onProceed,
  onClose,
}) => {
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Multi-language description bundle
  const [descEn, setDescEn] = useState<string>('');
  const [descHi, setDescHi] = useState<string>('');
  const [descTa, setDescTa] = useState<string>('');

  // UI state: 'preview' (shows description with Proceed & Edit buttons) | 'edit' (allows manual text editing)
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [activeTabLang, setActiveTabLang] = useState<'en' | 'hi' | 'ta'>('en');
  const [isFallback, setIsFallback] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (visible) {
      setMode('preview');
      setActiveTabLang(language === 'ta' ? 'ta' : language === 'hi' ? 'hi' : 'en');
      generateDescription();
    } else {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    }
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [visible]);

  // Robust prompt generation combining craft name, voice transcript, raw materials, dimensions, category
  const generateDescription = async (forceRefresh = false) => {
    const materialsText = materials.map((m) => `${m.qty} ${m.unit} ${m.name}`).join(', ');
    const dimText = `${dimensions.length}x${dimensions.width}x${dimensions.height} ${dimensions.dimensionUnit}, ${dimensions.weight} ${dimensions.weightUnit}`;
    const inputHash = `${craftName.trim()}_${categoryName.trim()}_${materialsText}_${dimText}_${craftStory.trim()}`;

    // Fast-path: Check input-hash cache first
    if (!forceRefresh && descriptionCache.has(inputHash)) {
      const cached = descriptionCache.get(inputHash)!;
      setDescEn(cached.en);
      setDescHi(cached.hi);
      setDescTa(cached.ta);
      setIsFallback(cached.isFallback);
      setIsGenerating(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const res = await apiClient.request<{
        title: string;
        description: string;
        description_hi?: string;
        description_ta?: string;
        tags: string[];
        provider: string;
        model: string;
        is_fallback: boolean;
      }>('/ai/product-description', {
        method: 'POST',
        timeoutMs: 12000,
        signal: controller.signal,
        body: JSON.stringify({
          name: craftName.trim() || 'Handcrafted Craft Piece',
          category: categoryName,
          materials: materialsText,
          dimensions: dimText,
          notes: craftStory,
        }),
      });

      if (res.success && res.data?.description) {
        const enVal = res.data.description.trim();
        const fallbackStatus = Boolean(res.data.is_fallback);

        // Synthesize regional translations aligned with the AI text
        const safeName = craftName.trim() || 'शिल्प कृति';
        const safeStory = craftStory.trim() || 'पारंपरिक तकनीक से निर्मित';
        const hiVal =
          res.data.description_hi ||
          `${safeName} पारंपरिक ${categoryName} शिल्प का एक उत्कृष्ट नमूना है। ${safeStory} यह प्राकृतिक ${materialsText || 'सामग्री'} से हस्तनिर्मित है (आकार: ${dimText})। प्रत्येक शिल्प कृति अद्वितीय है और सदियों पुरानी धरोहर को दर्शाती है।`;
        const taVal =
          res.data.description_ta ||
          `${safeName} என்பது தலைமுறை தலைமுறையாகப் பேணப்படும் பாரம்பரிய ${categoryName} கைவினைக் கலைப் படைப்பாகும். ${safeStory} இயற்கை ${materialsText || 'பொருட்கள்'} கொண்டு கைவண்ணத்தால் உருவானது (அளவு: ${dimText}). ஒவ்வொரு படைப்பும் தனித்துவமானது.`;

        setDescEn(enVal);
        setDescHi(hiVal);
        setDescTa(taVal);
        setIsFallback(fallbackStatus);

        descriptionCache.set(inputHash, {
          en: enVal,
          hi: hiVal,
          ta: taVal,
          isFallback: fallbackStatus,
        });
      } else {
        synthesizeFallbackDescription(materialsText, dimText);
        setIsFallback(true);
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        synthesizeFallbackDescription(materialsText, dimText);
        setIsFallback(true);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const synthesizeFallbackDescription = (materialsText: string, dimText: string) => {
    const safeName = craftName.trim() || 'Traditional Heritage Craft Piece';
    const safeStory = craftStory.trim() || 'Meticulously shaped by skilled master artisans using generational techniques.';
    const safeMaterials = materialsText || 'natural eco-friendly local materials';

    const enText = `The ${safeName} is an authentic handcrafted masterpiece created under generational traditions. ${safeStory} Formed from pure ${safeMaterials}, each piece is individual and unique, measuring ${dimText}. Perfectly suited for cultural homes and discerning collectors seeking genuine craftsmanship.`;

    const hiText = `${safeName} पारंपरिक भारतीय शिल्प कौशल का एक उत्कृष्ट नमूना है। ${safeStory} यह प्राकृतिक ${safeMaterials} से हस्तनिर्मित है (आकार: ${dimText})। प्रत्येक शिल्प कृति अद्वितीय है और सदियों पुरानी धरोहर को दर्शाती है।`;

    const taText = `${safeName} என்பது தலைமுறை தலைமுறையாகப் பேணப்படும் பாரம்பரிய கைவினைக் கலைப் படைப்பாகும். ${safeStory} இயற்கை ${safeMaterials} கொண்டு கைவண்ணத்தால் உருவானது (அளவு: ${dimText}). ஒவ்வொரு பொருளும் தனித்துவமானது.`;

    setDescEn(enText);
    setDescHi(hiText);
    setDescTa(taText);
  };

  const handleProceed = () => {
    speechService.triggerHaptic('success');
    onProceed({
      en: descEn.trim(),
      hi: descHi.trim() || descEn.trim(),
      ta: descTa.trim() || descEn.trim(),
    });
    onClose();
  };

  const currentDisplayDesc =
    activeTabLang === 'ta' ? descTa : activeTabLang === 'hi' ? descHi : descEn;

  const setCurrentDisplayDesc = (text: string) => {
    if (activeTabLang === 'ta') setDescTa(text);
    else if (activeTabLang === 'hi') setDescHi(text);
    else setDescEn(text);
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleBox}>
              <Text style={styles.headerEmoji}>✨</Text>
              <View>
                <Text style={styles.modalTitle}>
                  {language === 'ta'
                    ? 'AI கைவினை விளக்கம்'
                    : language === 'hi'
                      ? 'एआई शिल्प विवरण'
                      : 'AI Product Description'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {language === 'ta'
                    ? 'பெயர், குரல் கதை, மூலப்பொருட்கள் & அளவுகள் அடிப்படையில் உருவானது'
                    : language === 'hi'
                      ? 'नाम, आवाज़ कहानी, सामग्री व आकार के आधार पर तैयार'
                      : 'Generated from name, voice story, raw materials & dimensions'}
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Language Selector Pills */}
          <View style={styles.languagePillsRow}>
            <TouchableOpacity
              style={[styles.langPill, activeTabLang === 'en' && styles.langPillActive]}
              onPress={() => setActiveTabLang('en')}
            >
              <Text style={[styles.langPillText, activeTabLang === 'en' && styles.langPillTextActive]}>
                English
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.langPill, activeTabLang === 'hi' && styles.langPillActive]}
              onPress={() => setActiveTabLang('hi')}
            >
              <Text style={[styles.langPillText, activeTabLang === 'hi' && styles.langPillTextActive]}>
                हिन्दी
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.langPill, activeTabLang === 'ta' && styles.langPillActive]}
              onPress={() => setActiveTabLang('ta')}
            >
              <Text style={[styles.langPillText, activeTabLang === 'ta' && styles.langPillTextActive]}>
                தமிழ்
              </Text>
            </TouchableOpacity>
          </View>

          {/* Body Content */}
          <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
            {isGenerating ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={COLORS.terracotta || '#C2410C'} />
                <Text style={styles.loadingHeading}>
                  {language === 'ta'
                    ? 'AI கைவினை விளக்கத்தை உருவாக்குகிறது...'
                    : language === 'hi'
                      ? 'एआई प्रामाणिक विवरण तैयार कर रहा है...'
                      : 'Weaving authentic artisan description...'}
                </Text>
                <Text style={styles.loadingSub}>
                  Harmonizing craft story, materials, and artisan dimensions
                </Text>
                <View style={styles.loadingStepsBox}>
                  <Text style={styles.loadingStepItem}>✓ Analyzing craft name & story narrative</Text>
                  <Text style={styles.loadingStepItem}>⏳ Calculating material specs & dimensions</Text>
                  <Text style={styles.loadingStepItem}>✦ Crafting English, Hindi & Tamil translations</Text>
                </View>
                <TouchableOpacity
                  style={styles.cancelLoadingBtn}
                  onPress={() => {
                    if (abortControllerRef.current) {
                      abortControllerRef.current.abort();
                      abortControllerRef.current = null;
                    }
                    setIsGenerating(false);
                    const matText = materials.map((m) => `${m.qty} ${m.unit} ${m.name}`).join(', ');
                    const dText = `${dimensions.length}x${dimensions.width}x${dimensions.height} ${dimensions.dimensionUnit}`;
                    synthesizeFallbackDescription(matText, dText);
                  }}
                >
                  <Text style={styles.cancelLoadingBtnText}>✕ Cancel Generation</Text>
                </TouchableOpacity>
              </View>
            ) : errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <TouchableOpacity style={styles.retryBtn} onPress={() => generateDescription(true)}>
                    <Text style={styles.retryBtnText}>🔄 Retry Generation</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.retryBtn, { backgroundColor: '#F3F4F6', borderColor: '#D1D5DB' }]}
                    onPress={() => {
                      setErrorMsg(null);
                      const matText = materials.map((m) => `${m.qty} ${m.unit} ${m.name}`).join(', ');
                      const dText = `${dimensions.length}x${dimensions.width}x${dimensions.height} ${dimensions.dimensionUnit}`;
                      synthesizeFallbackDescription(matText, dText);
                    }}
                  >
                    <Text style={[styles.retryBtnText, { color: '#374151' }]}>Use Fast Draft</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : mode === 'preview' ? (
              /* PREVIEW MODE: Displays description with exactly 2 actions: Proceed and Edit */
              <View style={styles.previewBox}>
                <View style={styles.summaryBadgeRow}>
                  <Text style={styles.summaryBadge}>🏺 {categoryName}</Text>
                  <Text style={styles.summaryBadge}>📸 {photosCount} Photos</Text>
                  <Text style={styles.summaryBadge}>🏷️ {craftName || 'Craft'}</Text>
                  <View style={[styles.originBadge, isFallback ? styles.fallbackBadge : styles.aiBadge]}>
                    <Text style={[styles.originBadgeText, isFallback ? styles.fallbackBadgeText : styles.aiBadgeText]}>
                      {isFallback
                        ? (language === 'ta' ? '⚙️ டெம்ப்ளேட் வரைவு (AI ஆஃப்லைன்)' : language === 'hi' ? '⚙️ टेम्पलेट आधारित प्रारूप (एआई ऑफलाइन)' : '⚙️ Template-Based (AI Offline)')
                        : (language === 'ta' ? '✨ AI உருவாக்கிய விளக்கம்' : language === 'hi' ? '✨ एआई जनरेटेड विवरण' : '✨ AI-Generated')}
                    </Text>
                  </View>
                </View>

                <View style={styles.descriptionCard}>
                  <Text style={styles.descriptionText}>
                    {currentDisplayDesc || 'No description generated yet.'}
                  </Text>
                </View>

                <View style={styles.hintBox}>
                  <Text style={styles.hintText}>
                    💡 {language === 'ta'
                      ? 'இந்த விளக்கத்தை ஏற்க "Proceed" தட்டவும், மாற்ற "Edit" தட்டவும்.'
                      : language === 'hi'
                        ? 'इस विवरण को स्वीकार करने हेतु "Proceed" दबाएं, सुधारने के लिए "Edit" दबाएं।'
                        : 'Tap "Proceed" to accept into craft listing, or "Edit" to customize.'}
                  </Text>
                </View>
              </View>
            ) : (
              /* EDIT MODE: Editable text field allowing manual modifications, save, and continue */
              <View style={styles.editBox}>
                <Text style={styles.editLabel}>
                  {language === 'ta'
                    ? 'விளக்கத்தை திருத்தவும்:'
                    : language === 'hi'
                      ? 'विवरण में मनचाहा बदलाव करें:'
                      : 'Edit Description Manually:'}
                </Text>
                <TextInput
                  style={styles.textEditorInput}
                  value={currentDisplayDesc}
                  onChangeText={setCurrentDisplayDesc}
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                />
              </View>
            )}
          </ScrollView>

          {/* Action Footer: EXACTLY TWO ACTIONS (Proceed and Edit) */}
          {!isGenerating && !errorMsg && (
            <View style={styles.footerRow}>
              {mode === 'preview' ? (
                <>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.editBtn]}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      setMode('edit');
                    }}
                  >
                    <Text style={styles.editBtnText}>✏️ Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.proceedBtn]}
                    onPress={handleProceed}
                  >
                    <Text style={styles.proceedBtnText}>Proceed →</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.editBtn]}
                    onPress={() => {
                      speechService.triggerHaptic('light');
                      setMode('preview');
                    }}
                  >
                    <Text style={styles.editBtnText}>Cancel Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, styles.proceedBtn]}
                    onPress={handleProceed}
                  >
                    <Text style={styles.proceedBtnText}>Save & Proceed →</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FAF6EE', // Warm craft cream
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 36 : SPACING.lg,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  headerTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerEmoji: {
    fontSize: 26,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1C1917',
    fontFamily: 'serif',
  },
  modalSubtitle: {
    fontSize: 11,
    color: '#78716C',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: '#E7DFC6',
    borderRadius: RADIUS.full,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#44403C',
  },
  languagePillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  langPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  langPillActive: {
    backgroundColor: COLORS.deepGreen || '#1B4D3E',
    borderColor: COLORS.deepGreen || '#1B4D3E',
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#57534E',
  },
  langPillTextActive: {
    color: '#FFFFFF',
  },
  scrollBody: {
    maxHeight: 340,
  },
  scrollContent: {
    paddingBottom: SPACING.md,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
    marginTop: 14,
  },
  loadingSub: {
    fontSize: 12,
    color: '#78716C',
    marginTop: 4,
  },
  loadingStepsBox: {
    marginTop: 14,
    backgroundColor: '#F5EBE1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    gap: 4,
    width: '100%',
  },
  loadingStepItem: {
    fontSize: 11,
    color: '#57534E',
    fontWeight: '500',
  },
  cancelLoadingBtn: {
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  cancelLoadingBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  errorBox: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
    marginBottom: 12,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#C2410C',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  previewBox: {
    gap: SPACING.sm,
  },
  summaryBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  summaryBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78716C',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: '#E5DAC8',
  },
  descriptionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#E5DAC8',
    elevation: 1,
  },
  descriptionText: {
    fontSize: 15,
    lineHeight: 24,
    color: '#292524',
  },
  hintBox: {
    marginTop: 4,
    paddingHorizontal: 4,
  },
  hintText: {
    fontSize: 12,
    color: '#78716C',
    lineHeight: 18,
  },
  editBox: {
    gap: 8,
  },
  editLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#44403C',
  },
  textEditorInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.terracotta || '#C2410C',
    fontSize: 15,
    lineHeight: 24,
    color: '#1C1917',
    minHeight: 140,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: '#E5DAC8',
  },
  actionBtn: {
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#D6C7A8',
  },
  editBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#44403C',
  },
  proceedBtn: {
    flex: 1.5,
    backgroundColor: COLORS.terracotta || '#C2410C',
  },
  proceedBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  originBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: 'center',
  },
  aiBadge: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  fallbackBadge: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  originBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  aiBadgeText: {
    color: '#065F46',
  },
  fallbackBadgeText: {
    color: '#92400E',
  },
});
