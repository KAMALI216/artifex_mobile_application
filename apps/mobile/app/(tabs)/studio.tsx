import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Speech from 'expo-speech';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { TextFreeButton } from '@/components/TextFreeButton';

export default function StudioScreen() {
  const { t, i18n } = useTranslation();

  const [isRecording, setIsRecording] = useState(false);
  const [hasDraft] = useState(true);
  const [useEnhanced, setUseEnhanced] = useState(true);
  const [artisanHours, setArtisanHours] = useState(12);

  const baseWage = 95; // Madhubani cluster fair wage
  const lang = i18n.language || 'en';
  const materialCost = 350;
  const calculatedLabor = artisanHours * baseWage;
  const recommendedPrice = Math.round(materialCost + calculatedLabor + calculatedLabor * 0.15);

  const toggleRecording = () => {
    if (!isRecording) {
      setIsRecording(true);
      const startSpeech =
        lang === 'ta'
          ? 'பேசத் தொடங்குங்கள். உங்கள் தயாரிப்பின் கதையைக் கூறுங்கள்.'
          : lang === 'hi'
          ? 'बोलना शुरू करें। अपने सामान की कहानी बताएं।'
          : 'Start speaking. Tell the story and details of your craft piece.';
      Speech.speak(startSpeech, { language: lang });
    } else {
      setIsRecording(false);
      const stopSpeech =
        lang === 'ta'
          ? 'குரல் பதிவு செய்யப்பட்டது. விவரங்களை உருவாக்குகிறோம்.'
          : lang === 'hi'
          ? 'आवाज़ रिकॉर्ड हो गई है। हम विवरण बना रहे हैं।'
          : 'Voice recorded. Creating product draft details.';
      Speech.speak(stopSpeech, { language: lang });
    }
  };

  const handleApprove = () => {
    const successSpeech =
      lang === 'ta'
        ? 'வாழ்த்துக்கள்! உங்கள் கைவினைப்பொருள் வெளியிடப்பட்டது.'
        : lang === 'hi'
        ? 'बधाई हो! आपकी कला का सामान प्रकाशित हो गया है।'
        : 'Congratulations! Your craft product has been successfully published.';
    Speech.speak(successSpeech, { language: lang });

    const alertMsg =
      lang === 'ta'
        ? 'உங்கள் கைவினைப்பொருள் இப்போது வாங்குபவர்களுக்குக் கிடைக்கும்.'
        : lang === 'hi'
        ? 'आपका सामान अब खरीदारों के लिए उपलब्ध है।'
        : 'Your product is now published and available to wholesale buyers.';
    Alert.alert(t('published'), alertMsg);
  };

  const handleRevert = () => {
    setUseEnhanced(false);
    const revertSpeech =
      lang === 'ta'
        ? 'அசல் புகைப்படம் மீட்டமைக்கப்பட்டது.'
        : lang === 'hi'
        ? 'असली फोटो वापस लगा दी गई है।'
        : 'Reverted to original camera capture.';
    Speech.speak(revertSpeech, { language: lang });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* 1. Voice Capture Studio */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>
          {lang === 'ta' ? '🎙️ குரல் பதிவு ஸ்டுடியோ' : lang === 'hi' ? '🎙️ बोलकर बताएं' : '🎙️ Voice Story Studio'}
        </Text>
        <Text style={styles.hint}>
          {lang === 'ta'
            ? 'மைக் பொத்தானை அழுத்திப் பேசவும்: மூலப்பொருள், வண்ணங்கள், செய்முறை நேரம் மற்றும் கதை.'
            : lang === 'hi'
            ? 'माइक दबाएं और बताएं: सामग्री, रंग, बनाने का समय और इसकी कहानी।'
            : 'Tap mic and speak: raw materials, authentic colors, crafting duration, and heritage story.'}
        </Text>

        <View style={styles.voiceCenter}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={isRecording ? t('stopRecording') : t('tapToTalk')}
            style={[
              styles.giantRecordBtn,
              isRecording ? styles.recordingActive : styles.recordingIdle,
            ]}
            onPress={toggleRecording}
          >
            <Text style={styles.recordIcon}>{isRecording ? '⏹️' : '🎙️'}</Text>
            <Text style={styles.recordLabel}>
              {isRecording ? t('stopRecording') : t('tapToTalk')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. AI Draft & Fidelity Review */}
      {hasDraft && (
        <View style={styles.card}>
          <View style={styles.draftHeaderRow}>
            <Text style={styles.cardHeader}>
              {lang === 'ta' ? '✨ வரைவு மதிப்பாய்வு' : lang === 'hi' ? '✨ तैयार ड्राफ्ट' : '✨ AI Draft Review'}
            </Text>
            <View style={styles.badgeSuccess}>
              <Text style={styles.badgeText}>Fidelity 94% ✓</Text>
            </View>
          </View>

          {/* Photo comparison toggle */}
          <View style={styles.photoBox}>
            <Text style={styles.photoLabel}>
              {useEnhanced
                ? (lang === 'ta' ? '✨ மேம்படுத்தப்பட்ட படம்' : lang === 'hi' ? '✨ उन्नत फोटो' : '✨ AI Enhanced Photo')
                : (lang === 'ta' ? '📷 அசல் புகைப்படம்' : lang === 'hi' ? '📷 मूल फोटो' : '📷 Original Photo')}
            </Text>
            <Text style={styles.photoSubtext}>
              {useEnhanced
                ? (lang === 'ta' ? 'இயற்கை வண்ணங்கள் மற்றும் நுணுக்கங்கள் பாதுகாக்கப்பட்டுள்ளன.' : lang === 'hi' ? 'प्राकृतिक रंगों की चमक और शिल्प प्रामाणिकता सुरक्षित रखी गई है।' : 'Natural dyes, textures, and GI craft authenticity strictly preserved.')
                : (lang === 'ta' ? 'அசல் கைவினை புகைப்படம்.' : lang === 'hi' ? 'मूल हस्तशिल्प फोटो।' : 'Original handicraft camera capture.')}
            </Text>
            <View style={styles.photoToggleRow}>
              <TouchableOpacity
                style={[styles.smallToggle, useEnhanced && styles.toggleActive]}
                onPress={() => setUseEnhanced(true)}
              >
                <Text style={styles.toggleText}>
                  {lang === 'ta' ? 'மேம்பட்டது' : lang === 'hi' ? 'उन्नत' : 'Enhanced'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.smallToggle, !useEnhanced && styles.toggleActive]}
                onPress={handleRevert}
              >
                <Text style={styles.toggleText}>
                  {lang === 'ta' ? 'அசல்' : lang === 'hi' ? 'मूल' : 'Original'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Explainable Pricing Breakdown */}
          <View style={styles.pricingSection}>
            <Text style={styles.pricingTitle}>
              💰 {t('fairPrice')}: ₹{recommendedPrice}
            </Text>
            <Text style={styles.pricingDesc}>
              {lang === 'ta' ? 'நியாயமான வாழ்க்கை ஊதிய உத்தரவாதம்' : lang === 'hi' ? 'कारीगर न्यूनतम मजदूरी गारंटी' : 'Fair Living Wage Guaranteed'}
            </Text>

            <View style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>🎨 {t('materialExpense')}:</Text>
              <Text style={styles.breakdownValue}>₹{materialCost}</Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>
                ⏱️ {t('hoursSpent')} ({artisanHours} {lang === 'ta' ? 'மணி' : lang === 'hi' ? 'घंटे' : 'hrs'} × ₹{baseWage}/hr):
              </Text>
              <Text style={styles.breakdownValue}>₹{calculatedLabor}</Text>
            </View>

            {/* Hours adjustment buttons */}
            <View style={styles.hoursAdjuster}>
              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => setArtisanHours(Math.max(1, artisanHours - 1))}
              >
                <Text style={styles.adjustBtnText}>
                  {lang === 'ta' ? '- 1 மணி' : lang === 'hi' ? '- 1 घंटा' : '- 1 Hour'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.hoursDisplay}>{artisanHours} Hours</Text>
              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => setArtisanHours(artisanHours + 1)}
              >
                <Text style={styles.adjustBtnText}>
                  {lang === 'ta' ? '+ 1 மணி' : lang === 'hi' ? '+ 1 घंटा' : '+ 1 Hour'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Wholesale discount indicator */}
            <View style={styles.wholesaleBox}>
              <Text style={styles.wholesaleText}>
                {lang === 'ta'
                  ? `📦 B2B மொத்த விலை: 10+ அலகுகளுக்கு 15% தள்ளுபடி (₹${Math.round(recommendedPrice * 0.85)}/unit)`
                  : lang === 'hi'
                  ? `📦 B2B थोक मूल्य: 10+ इकाइयों पर 15% छूट (₹${Math.round(recommendedPrice * 0.85)}/unit)`
                  : `📦 B2B Wholesale Tier: 15% off for 10+ units (₹${Math.round(recommendedPrice * 0.85)}/unit)`}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <TextFreeButton
              label={t('approve')}
              icon="✓"
              colorCue="green"
              size="large"
              onPress={handleApprove}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: SPACING.xs,
  },
  hint: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: SPACING.md,
  },
  voiceCenter: {
    alignItems: 'center',
    marginVertical: SPACING.sm,
  },
  giantRecordBtn: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  recordingIdle: {
    backgroundColor: COLORS.primary,
  },
  recordingActive: {
    backgroundColor: COLORS.actionRed,
  },
  recordIcon: {
    fontSize: 44,
  },
  recordLabel: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
    marginTop: SPACING.xs,
  },
  draftHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  badgeSuccess: {
    backgroundColor: COLORS.actionGreenLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  badgeText: {
    color: COLORS.actionGreen,
    fontSize: 12,
    fontWeight: '700',
  },
  photoBox: {
    backgroundColor: COLORS.surfaceHighlight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginVertical: SPACING.sm,
    alignItems: 'center',
  },
  photoLabel: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  photoSubtext: {
    color: COLORS.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  photoToggleRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  smallToggle: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  toggleActive: {
    borderColor: COLORS.primaryLight,
    backgroundColor: COLORS.primaryDark,
  },
  toggleText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  pricingSection: {
    backgroundColor: COLORS.surfaceHighlight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.sm,
  },
  pricingTitle: {
    color: COLORS.turmeric,
    fontSize: 22,
    fontWeight: '900',
  },
  pricingDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginBottom: SPACING.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  breakdownLabel: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  breakdownValue: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  hoursAdjuster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
  },
  adjustBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceHighlight,
    borderRadius: RADIUS.sm,
  },
  adjustBtnText: {
    color: COLORS.primaryLight,
    fontWeight: '700',
  },
  hoursDisplay: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  wholesaleBox: {
    marginTop: SPACING.md,
    padding: SPACING.sm,
    backgroundColor: '#1E1B4B',
    borderRadius: RADIUS.sm,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primaryLight,
  },
  wholesaleText: {
    color: '#C7D2FE',
    fontSize: 12,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
});
