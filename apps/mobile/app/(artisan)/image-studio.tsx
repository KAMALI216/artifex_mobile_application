import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert } from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { useNetworkStore } from '@/stores/networkStore';
import { useOutboxStore } from '@/services/outbox';
import { speechService } from '@/services/speech';
import { ImageCompare } from '@/components/ImageCompare';
import { QualityScoreRing } from '@/components/QualityScoreRing';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';
import { Toast } from '@/components/Toast';
import { ImageEditorModal, EditablePhoto } from '@/components/ImageEditorModal';
import { safeGoBack } from '@/services/userFriendlyErrors';

interface StudioImage {
  id: string;
  originalUri: string;
  enhancedUri: string;
  isPrimary: boolean;
  deltaE: number;
  edgeSsim: number;
  clipSim: number;
  qualityScore: number;
  guardrailPassed: boolean;
  autoReverted: boolean;
  revertReason?: string;
}

const INITIAL_IMAGES: StudioImage[] = [
  {
    id: 'img-1',
    originalUri: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600',
    enhancedUri: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600',
    isPrimary: true,
    deltaE: 1.78,
    edgeSsim: 0.958,
    clipSim: 0.990,
    qualityScore: 92,
    guardrailPassed: true,
    autoReverted: false,
  },
  {
    id: 'img-2',
    originalUri: 'https://images.unsplash.com/photo-1607344645866-009c320c5ab8?w=600',
    enhancedUri: 'https://images.unsplash.com/photo-1607344645866-009c320c5ab8?w=600',
    isPrimary: false,
    deltaE: 8.42,
    edgeSsim: 0.812,
    clipSim: 0.915,
    qualityScore: 84,
    guardrailPassed: false,
    autoReverted: true,
    revertReason: 'Color shifted beyond threshold (ΔE=8.42 > 8.0)',
  },
];

export default function ImageStudioScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const isConnected = useNetworkStore((state) => state.isConnected);
  const enqueueOutbox = useOutboxStore((state) => state.enqueue);

  const [images, setImages] = useState<StudioImage[]>(INITIAL_IMAGES);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Background style choices
  const [bgStyle, setBgStyle] = useState<'neutral_cream' | 'white' | 'soft_gradient' | 'keep_original'>('neutral_cream');

  // Per-step toggles
  const [enableLighting, setEnableLighting] = useState(true);
  const [enableBgCleanup, setEnableBgCleanup] = useState(true);
  const [enableSuperRes, setEnableSuperRes] = useState(true);

  // Use original flag
  const [useOriginal, setUseOriginal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<EditablePhoto | null>(null);

  const activeImage = images[selectedIndex] || images[0];

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'AI பட ஸ்டுடியோ. உங்கள் கைவினைப் பொருளின் வண்ணங்கள் மாறாமல் இருப்பதை எங்கள் பாதுகாப்பு முறை உறுதி செய்கிறது. பின்புலத்தை மாற்றவும், அசல் படத்துடன் ஒப்பிடவும் இங்கே கட்டுப்பாடுகள் உள்ளன.'
      : selectedLanguage === 'hi'
      ? 'एआई इमेज स्टूडियो। अपनी फोटो को पहले और बाद में स्लाइडर से देखें। एआई ने रंग सुरक्षित रखते हुए रोशनी और पृष्ठभूमि को सुधारा है।'
      : 'AI Image Studio. Compare before and after with the split slider. AI enhances illumination and background while strictly preserving authentic craft colors and textures.';

  const handleSetPrimary = (index: number) => {
    speechService.triggerHaptic('medium');
    setImages((prev) =>
      prev.map((img, i) => ({
        ...img,
        isPrimary: i === index,
      }))
    );
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'முதன்மை புகைப்படம் தேர்ந்தெடுக்கப்பட்டது ⭐'
        : selectedLanguage === 'hi'
        ? 'मुख्य फोटो चुनी गई ⭐'
        : 'Primary photo selected ⭐'
    );
  };

  const handleReorder = (direction: 'left' | 'right') => {
    speechService.triggerHaptic('light');
    if (direction === 'left' && selectedIndex > 0) {
      const copy = [...images];
      const temp = copy[selectedIndex];
      copy[selectedIndex] = copy[selectedIndex - 1];
      copy[selectedIndex - 1] = temp;
      setImages(copy);
      setSelectedIndex(selectedIndex - 1);
    } else if (direction === 'right' && selectedIndex < images.length - 1) {
      const copy = [...images];
      const temp = copy[selectedIndex];
      copy[selectedIndex] = copy[selectedIndex + 1];
      copy[selectedIndex + 1] = temp;
      setImages(copy);
      setSelectedIndex(selectedIndex + 1);
    }
  };

  const handleDelete = () => {
    if (images.length <= 1) {
      const alertTitle = selectedLanguage === 'ta' ? 'நிறுத்துக' : selectedLanguage === 'hi' ? 'रोकें' : 'Cannot Delete';
      const alertMsg = selectedLanguage === 'ta' ? 'குறைந்தது 1 புகைப்படம் இருக்க வேண்டும்.' : selectedLanguage === 'hi' ? 'कम से कम 1 फोटो होना आवश्यक है।' : 'At least 1 photo is required.';
      Alert.alert(alertTitle, alertMsg);
      return;
    }
    speechService.triggerHaptic('warning');
    const filtered = images.filter((_, i) => i !== selectedIndex);
    setImages(filtered);
    setSelectedIndex(0);
    setToastMessage(
      selectedLanguage === 'ta'
        ? 'புகைப்படம் நீக்கப்பட்டது 🗑️'
        : selectedLanguage === 'hi'
        ? 'फोटो हटा दी गई 🗑️'
        : 'Photo removed 🗑️'
    );
  };

  const handleSaveAndApprove = () => {
    speechService.triggerHaptic('success');

    if (!isConnected) {
      // Offline queue
      enqueueOutbox({
        table: 'product_images',
        recordId: activeImage.id,
        action: 'update',
        payload: {
          is_enhanced_approved: !useOriginal,
          background_style: bgStyle,
          enable_lighting: enableLighting,
          enable_bg_cleanup: enableBgCleanup,
          enable_super_res: enableSuperRes,
        },
      });
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'ஆஃப்லைன் வரிசையில் பாதுகாக்கப்பட்டது. இணையம் வந்ததும் ஒத்திசைக்கப்படும்! 📡'
          : selectedLanguage === 'hi'
          ? 'ऑफलाइन कतार में सुरक्षित। इंटरनेट आने पर सिंक होगा! 📡'
          : 'Queued offline. Will sync automatically when connected! 📡'
      );
    } else {
      setToastMessage(
        selectedLanguage === 'ta'
          ? 'பட ஸ்டுடியோ மாற்றங்கள் சேமிக்கப்பட்டன! ✓'
          : selectedLanguage === 'hi'
          ? 'इमेज स्टूडियो परिवर्तन सुरक्षित हुए! ✓'
          : 'Image studio changes saved! ✓'
      );
    }

    setTimeout(() => {
      safeGoBack(router, '/(artisan)/products');
    }, 1200);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {toastMessage && (
        <Toast
          message={toastMessage}
          type="info"
          onDismiss={() => setToastMessage(null)}
        />
      )}

      {/* Top Header */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.badge}>
            {selectedLanguage === 'ta' ? '✨ ஆர்டிஃபெக்ஸ் பட ஸ்டுடியோ' : selectedLanguage === 'hi' ? '✨ आर्टिफ़ेक्स इमेज स्टूडियो' : '✨ Artifex Image Studio'}
          </Text>
          <Text style={styles.subBadge}>
            {selectedLanguage === 'ta' ? 'வண்ணம் & அமைப்பு பாதுகாக்கப்பட்டது' : selectedLanguage === 'hi' ? 'रंग और शिल्प बनावट सुरक्षित' : 'Color & Craft Texture Preserved'}
          </Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Before / After Interactive Split Slider */}
      <View style={styles.sliderSection}>
        <ImageCompare
          originalUri={activeImage.originalUri}
          enhancedUri={useOriginal ? activeImage.originalUri : activeImage.enhancedUri}
          ssim={activeImage.edgeSsim}
          deltaE={activeImage.deltaE}
        />
        <View style={styles.sliderHintRow}>
          <Text style={styles.sliderHintText}>
            {selectedLanguage === 'ta' ? '⟵ அசல் படம்' : selectedLanguage === 'hi' ? '⟵ मूल फोटो' : '⟵ Original Photo'}
          </Text>
          <Text style={styles.sliderHintText}>
            {selectedLanguage === 'ta' ? 'மேம்படுத்தப்பட்டது ⟶' : selectedLanguage === 'hi' ? 'एआई सुधार ⟶' : 'AI Enhanced ⟶'}
          </Text>
        </View>
      </View>

      {/* Fidelity Guardrail Badge (Tick or Warning) */}
      <View style={[styles.fidelityCard, !activeImage.guardrailPassed && styles.fidelityCardWarning]}>
        <View style={styles.fidelityHeader}>
          <Text style={[styles.fidelityIcon, !activeImage.guardrailPassed && styles.fidelityIconWarning]}>
            {activeImage.guardrailPassed ? '✓' : '⚠️'}
          </Text>
          <View style={styles.fidelityTextCol}>
            <Text style={[styles.fidelityTitle, !activeImage.guardrailPassed && styles.fidelityTitleWarning]}>
              {activeImage.guardrailPassed
                ? (selectedLanguage === 'ta' ? 'வண்ணம் & கைவினை அமைப்பு பாதுகாக்கப்பட்டது' : selectedLanguage === 'hi' ? 'रंग और शिल्प बनावट सुरक्षित' : 'Color & Craft Texture Preserved')
                : (selectedLanguage === 'ta' ? 'இயற்கை வண்ணப் பாதுகாப்பு: அசல் மீட்டமைக்கப்பட்டது' : selectedLanguage === 'hi' ? 'प्राकृतिक रंग सुरक्षा: मूल रंग स्वतः वापस लौटाया गया' : 'Fidelity Guardrail: Reverted to Original Color')}
            </Text>
            <Text style={[styles.fidelityDesc, !activeImage.guardrailPassed && styles.fidelityDescWarning]}>
              CIEDE2000 ΔE: {activeImage.deltaE} ({selectedLanguage === 'ta' ? 'வரம்பு' : selectedLanguage === 'hi' ? 'मानक' : 'Target'} &lt; 8.0) • Edge-SSIM: {activeImage.edgeSsim} • CLIP-Sim: {activeImage.clipSim}
              {activeImage.autoReverted && activeImage.revertReason ? `\nReason: ${activeImage.revertReason}` : ''}
            </Text>
          </View>
        </View>
      </View>

      {/* Quality Score Ring & Mapped Faults */}
      <QualityScoreRing
        score={activeImage.qualityScore}
        issues={[
          {
            key: 'sharp',
            icon: '✨',
            label: selectedLanguage === 'ta' ? 'கூர்மையான விளிம்புகள்' : selectedLanguage === 'hi' ? 'तीक्ष्ण किनारे' : 'Sharp Edges',
          },
          {
            key: 'light',
            icon: '💡',
            label: selectedLanguage === 'ta' ? 'சீரான வெளிச்சம்' : selectedLanguage === 'hi' ? 'संतुलित रोशनी' : 'Balanced Lighting',
          },
        ]}
      />

      {/* Background Style Selector Chips */}
      <View style={styles.sectionBox}>
        <Text style={styles.sectionTitle}>
          {selectedLanguage === 'ta' ? 'பின்புல பாணியைத் தேர்ந்தெடுக்கவும்' : selectedLanguage === 'hi' ? 'पृष्ठभूमि शैली चुनें' : 'Choose Background Style'}
        </Text>
        <View style={styles.bgStyleGrid}>
          {([
            {
              key: 'neutral_cream',
              label: selectedLanguage === 'ta' ? 'இயற்கை கிரீம்' : selectedLanguage === 'hi' ? 'तटस्थ क्रीम' : 'Neutral Cream',
              icon: '🏺',
              sub: '#F5EFE0',
            },
            {
              key: 'white',
              label: selectedLanguage === 'ta' ? 'ஸ்டுடியோ வெள்ளை' : selectedLanguage === 'hi' ? 'स्टूडियो सफेद' : 'Studio White',
              icon: '⚪',
              sub: 'White',
            },
            {
              key: 'soft_gradient',
              label: selectedLanguage === 'ta' ? 'மென்மையான பின்னணி' : selectedLanguage === 'hi' ? 'हल्का ग्रेडिएंट' : 'Soft Gradient',
              icon: '🌅',
              sub: 'Studio',
            },
            {
              key: 'keep_original',
              label: selectedLanguage === 'ta' ? 'அசல் வைக்கவும்' : selectedLanguage === 'hi' ? 'मूल रखें' : 'Keep Original',
              icon: '🖼️',
              sub: 'Original',
            },
          ] as const).map((styleItem) => {
            const isSelected = bgStyle === styleItem.key;
            return (
              <TouchableOpacity
                key={styleItem.key}
                style={[styles.styleChip, isSelected && styles.styleChipActive]}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  setBgStyle(styleItem.key);
                }}
              >
                <Text style={styles.styleIcon}>{styleItem.icon}</Text>
                <Text style={[styles.styleText, isSelected && styles.styleTextActive]}>
                  {styleItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Per-Step Enhancement Toggles */}
      <View style={styles.sectionBox}>
        <Text style={styles.sectionTitle}>
          {selectedLanguage === 'ta' ? 'படிநிலை மேம்பாட்டு அமைப்புகள்' : selectedLanguage === 'hi' ? 'कदम-दर-कदम सुधार टॉगल' : 'Pipeline Enhancement Controls'}
        </Text>

        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>
              {selectedLanguage === 'ta' ? 'வெளிச்சம் & பிரகாச மேம்பாடு' : selectedLanguage === 'hi' ? 'रोशनी व चमक सुधार' : 'Illumination & Exposure (Zero-DCE & CLAHE)'}
            </Text>
            <Text style={styles.toggleSub}>
              {selectedLanguage === 'ta' ? 'குறைந்த வெளிச்சத்தை இயற்கையாக மேம்படுத்துகிறது' : selectedLanguage === 'hi' ? 'कम रोशनी को स्वाभाविक रूप से बढ़ाता है' : 'Naturally enhances low-light captures'}
            </Text>
          </View>
          <Switch
            value={enableLighting}
            onValueChange={(val) => {
              speechService.triggerHaptic('light');
              setEnableLighting(val);
            }}
            trackColor={{ false: COLORS.border, true: COLORS.terracotta }}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>
              {selectedLanguage === 'ta' ? 'பின்புலம் & தொடர்பு நிழல்' : selectedLanguage === 'hi' ? 'पृष्ठभूमि व संपर्क छाया' : 'Background Clean & Contact Shadow'}
            </Text>
            <Text style={styles.toggleSub}>
              {selectedLanguage === 'ta' ? 'சுத்தமான பின்னணி மற்றும் மென்மையான நிழல்' : selectedLanguage === 'hi' ? 'अव्यवस्था हटाकर साफ संपर्क छाया जोड़ता है' : 'Removes clutter and adds subtle contact shadow'}
            </Text>
          </View>
          <Switch
            value={enableBgCleanup}
            onValueChange={(val) => {
              speechService.triggerHaptic('light');
              setEnableBgCleanup(val);
            }}
            trackColor={{ false: COLORS.border, true: COLORS.deepGreen }}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>
              {selectedLanguage === 'ta' ? '2x தெளிவுத்திறன் மேம்பாடு' : selectedLanguage === 'hi' ? '2x सुपर रेजोल्यूशन' : '2x Super Resolution Upscale'}
            </Text>
            <Text style={styles.toggleSub}>
              {selectedLanguage === 'ta' ? 'படங்களை தெளிவான 1080p தரத்திற்கு மாற்றுகிறது' : selectedLanguage === 'hi' ? 'छोटे चित्रों को स्पष्ट 1080p में बदलता है' : 'Upscales low-res previews to crisp 1080p'}
            </Text>
          </View>
          <Switch
            value={enableSuperRes}
            onValueChange={(val) => {
              speechService.triggerHaptic('light');
              setEnableSuperRes(val);
            }}
            trackColor={{ false: COLORS.border, true: COLORS.aiTeal }}
          />
        </View>
      </View>

      {/* Multi-Image Strip (Up to 6) */}
      <View style={styles.sectionBox}>
        <View style={styles.stripHeader}>
          <Text style={styles.sectionTitle}>
            {selectedLanguage === 'ta'
              ? `தயாரிப்பு புகைப்பட வரிசை (${images.length}/6)`
              : selectedLanguage === 'hi'
              ? `उत्पाद फोटो क्रम (${images.length}/6 फोटो)`
              : `Product Photos (${images.length}/6)`}
          </Text>
          <View style={styles.reorderArrows}>
            <TouchableOpacity
              style={styles.arrowBtn}
              onPress={() => handleReorder('left')}
              disabled={selectedIndex === 0}
            >
              <Text style={styles.arrowText}>◀️</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.arrowBtn}
              onPress={() => handleReorder('right')}
              disabled={selectedIndex === images.length - 1}
            >
              <Text style={styles.arrowText}>▶️</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbScroll}>
          {images.map((img, idx) => {
            const isCurrent = idx === selectedIndex;
            return (
              <TouchableOpacity
                key={img.id}
                style={[styles.thumbCard, isCurrent && styles.thumbCardActive]}
                onPress={() => setSelectedIndex(idx)}
              >
                <Text style={styles.thumbEmoji}>🏺</Text>
                {img.isPrimary && (
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryStar}>
                      {selectedLanguage === 'ta' ? '⭐ முதன்மை' : selectedLanguage === 'hi' ? '⭐ मुख्य' : '⭐ Primary'}
                    </Text>
                  </View>
                )}
                <Text style={styles.thumbNum}>#{idx + 1}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.imageActionRow}>
          <TouchableOpacity
            style={[styles.actionPill, { backgroundColor: '#F3EFE6' }]}
            onPress={() =>
              setEditingPhoto({
                id: activeImage.id,
                uri: activeImage.enhancedUri || activeImage.originalUri,
              })
            }
          >
            <Text style={[styles.actionPillText, { color: COLORS.terracotta }]}>
              ✂️ {selectedLanguage === 'ta' ? 'அளவெடு (1:1, 4:3)' : selectedLanguage === 'hi' ? 'क्रॉप करें (1:1, 4:3)' : 'Crop (1:1, 4:3, 16:9)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionPill}
            onPress={() => handleSetPrimary(selectedIndex)}
          >
            <Text style={styles.actionPillText}>
              {selectedLanguage === 'ta' ? '⭐ முதன்மை புகைப்படமாக்கு' : selectedLanguage === 'hi' ? '⭐ मुख्य फोटो बनाएं' : '⭐ Set as Primary'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionPill, styles.deletePill]}
            onPress={handleDelete}
          >
            <Text style={[styles.actionPillText, styles.deleteText]}>
              {selectedLanguage === 'ta' ? '🗑️ நீக்கு' : selectedLanguage === 'hi' ? '🗑️ फोटो हटाएं' : '🗑️ Remove Photo'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Undo & Use Original Buttons */}
      <View style={styles.undoRow}>
        <TouchableOpacity
          style={[styles.undoBtn, useOriginal && styles.undoBtnActive]}
          onPress={() => {
            speechService.triggerHaptic('medium');
            setUseOriginal(!useOriginal);
            if (!useOriginal) {
              const speakText = selectedLanguage === 'ta' ? 'அசல் புகைப்படம் தேர்ந்தெடுக்கப்பட்டது' : selectedLanguage === 'hi' ? 'मूल फोटो चुनी गई' : 'Original photo selected';
              speechService.speak(speakText, selectedLanguage);
            } else {
              const speakText = selectedLanguage === 'ta' ? 'AI மேம்பாடு பயன்படுத்தப்பட்டது' : selectedLanguage === 'hi' ? 'एआई सुधार लागू किया गया' : 'AI enhancement applied';
              speechService.speak(speakText, selectedLanguage);
            }
          }}
        >
          <Text style={styles.undoIcon}>{useOriginal ? '✨' : '↩️'}</Text>
          <Text style={styles.undoText}>
            {useOriginal
              ? (selectedLanguage === 'ta' ? 'AI மேம்பாட்டை மீட்டமைக்க' : selectedLanguage === 'hi' ? 'एआई सुधार वापस लाएं' : 'Restore AI Enhancement')
              : (selectedLanguage === 'ta' ? 'அசல் புகைப்படத்தைப் பயன்படுத்தவும்' : selectedLanguage === 'hi' ? 'मूल फोटो का उपयोग करें' : 'Use Original Photo')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Final Save / Approve Button */}
      <View style={styles.footer}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'மாற்றங்களை ஏற்று தொடரவும் ✓'
              : selectedLanguage === 'hi'
              ? 'परिवर्तन स्वीकारें और आगे बढ़ें ✓'
              : 'Accept Changes & Continue ✓'
          }
          variant="green"
          size="large"
          onPress={handleSaveAndApprove}
          accessibilityLabel="Accept enhanced images and return"
        />
      </View>

      {/* Image Editor Modal with Real Cropping (1:1, 4:3, 16:9, etc.) */}
      <ImageEditorModal
        visible={!!editingPhoto}
        photo={editingPhoto}
        language={selectedLanguage}
        onClose={() => setEditingPhoto(null)}
        onSave={(updated) => {
          setImages((prev) =>
            prev.map((img, i) =>
              i === selectedIndex
                ? { ...img, enhancedUri: updated.uri, originalUri: updated.uri }
                : img
            )
          );
          setEditingPhoto(null);
        }}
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
    gap: SPACING.md,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badge: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  subBadge: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '700',
    marginTop: 2,
  },
  sliderSection: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sliderHintRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  sliderHintText: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  fidelityCard: {
    backgroundColor: COLORS.greenSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.actionGreen,
  },
  fidelityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fidelityIcon: {
    fontSize: 20,
    color: COLORS.actionGreen,
    fontWeight: '900',
    marginRight: SPACING.sm,
  },
  fidelityTextCol: {
    flex: 1,
  },
  fidelityTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreenDark,
  },
  fidelityDesc: {
    fontSize: 11,
    color: COLORS.deepGreen,
    marginTop: 2,
  },
  fidelityCardWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
  },
  fidelityIconWarning: {
    color: '#D97706',
  },
  fidelityTitleWarning: {
    color: '#92400E',
  },
  fidelityDescWarning: {
    color: '#B45309',
  },
  sectionBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bgStyleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  styleChip: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.sm,
    alignItems: 'center',
    gap: 4,
  },
  styleChipActive: {
    backgroundColor: COLORS.terracottaLight,
    borderColor: COLORS.terracotta,
    borderWidth: 2,
  },
  styleIcon: {
    fontSize: 22,
  },
  styleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  styleTextActive: {
    color: COLORS.terracottaDark,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamMuted,
  },
  toggleTextCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  toggleSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  stripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reorderArrows: {
    flexDirection: 'row',
    gap: 6,
  },
  arrowBtn: {
    padding: 4,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.sm,
  },
  arrowText: {
    fontSize: 14,
  },
  thumbScroll: {
    flexDirection: 'row',
    marginVertical: SPACING.xs,
  },
  thumbCard: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    position: 'relative',
  },
  thumbCardActive: {
    borderColor: COLORS.terracotta,
    borderWidth: 2,
    backgroundColor: COLORS.terracottaLight,
  },
  thumbEmoji: {
    fontSize: 28,
  },
  primaryBadge: {
    position: 'absolute',
    top: -6,
    backgroundColor: COLORS.deepGreen,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
  },
  primaryStar: {
    fontSize: 9,
    color: '#FFF',
    fontWeight: '800',
  },
  thumbNum: {
    position: 'absolute',
    bottom: 2,
    right: 4,
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  imageActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  actionPill: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  actionPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  deletePill: {
    backgroundColor: COLORS.actionRedLight,
  },
  deleteText: {
    color: COLORS.actionRed,
  },
  undoRow: {
    alignItems: 'center',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 6,
  },
  undoBtnActive: {
    backgroundColor: COLORS.aiTealSurface,
    borderColor: COLORS.aiTeal,
  },
  undoIcon: {
    fontSize: 16,
  },
  undoText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  footer: {
    marginTop: SPACING.sm,
  },
});
