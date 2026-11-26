import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

export default function ConsentScreen() {
  const { t } = useTranslation(['consent', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const grantConsent = useAuthStore((state) => state.grantConsent);

  const [cameraConsent, setCameraConsent] = useState(true);
  const [micConsent, setMicConsent] = useState(true);
  const [aiConsent, setAiConsent] = useState(true);

  const fullConsentNarration =
    selectedLanguage === 'ta'
      ? 'ஆர்டிஃபெக்ஸ் அனுமதி வழிகாட்டல்: உங்கள் கைவினைப் பொருட்களின் புகைப்படங்களை எடுக்க கேமரா அனுமதி, உங்கள் குரலில் கைவினை வரலாற்றைப் பதிவு செய்ய மைக்ரோஃபோன் அனுமதி, மற்றும் உலகளாவிய மொழிகளில் மொழிபெயர்க்க மற்றும் நியாயமான விலையைக் கணக்கிட AI செயலாக்க அனுமதி தேவை. தொடர நான் ஒப்புக்கொள்கிறேன் என்பதை அழுத்தவும்.'
      : selectedLanguage === 'hi'
        ? 'आर्टिफ़ेक्स मीडिया एवं एआई सहमति: शिल्पों की स्पष्ट फोटो लेने और चमक सुधारने के लिए कैमरा अनुमति, आपकी मूल बोली में शिल्प की कहानी रिकॉर्ड करने के लिए माइक्रोफोन अनुमति, तथा वैश्विक भाषाओं में अनुवाद व उचित मूल्य ब्रेकडाउन के लिए एआई प्रोसेसिंग की आवश्यकता है। कृपया सहमति दें और आगे बढ़ें।'
        : 'Artifex Media & AI Permissions: Camera access to photograph crafts with illumination enhancement, microphone access to record heritage stories, and Multimodal AI processing for translations and fair price suggestions.';

  const handleReadFullConsent = async () => {
    speechService.triggerHaptic('medium');
    await speechService.speak(fullConsentNarration, selectedLanguage);
  };

  const handleAgreeAndContinue = async () => {
    speechService.triggerHaptic('success');
    await grantConsent();
    const currentProfile = useAuthStore.getState().profile;
    if (currentProfile?.onboarding_done) {
      if (currentProfile.role === 'buyer') {
        router.replace('/(buyer)');
      } else {
        router.replace('/(artisan)');
      }
    } else {
      router.push('/(auth)/onboarding');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <ProgressSteps totalSteps={5} currentStep={5} />
        <SpeakScreenButton textToSpeak={fullConsentNarration} variant="header" />
      </View>

      <View style={styles.header}>
        <Text style={styles.badge}>{t('trustPrivacy', { ns: 'consent' })}</Text>
        <Text style={styles.title}>{t('consentTitle', { ns: 'consent' })}</Text>
        <Text style={styles.subtitle}>{t('consentSubtitle', { ns: 'consent' })}</Text>
      </View>

      {/* Prominent Read Aloud Button */}
      <TouchableOpacity
        style={styles.readAloudCard}
        onPress={handleReadFullConsent}
        accessibilityRole="button"
        accessibilityLabel="Read all permissions aloud in selected language"
      >
        <Text style={styles.readAloudIcon}>🔊</Text>
        <View style={styles.readAloudTextCol}>
          <Text style={styles.readAloudTitle}>
            {t('readAloud', { ns: 'consent' })}
          </Text>
          <Text style={styles.readAloudDesc}>
            {t('readAloudSub', { ns: 'consent' })}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Consent Cards */}
      <View style={styles.consentList}>
        {/* Camera */}
        <View style={styles.consentCard}>
          <View style={styles.consentHeader}>
            <Text style={styles.cardEmoji}>📷</Text>
            <View style={styles.cardTitleCol}>
              <Text style={styles.cardTitle}>{t('camera', { ns: 'consent' })}</Text>
              <Text style={styles.cardDesc}>
                {t('cameraPermission', { ns: 'consent' })}
              </Text>
            </View>
            <Switch
              value={cameraConsent}
              onValueChange={(val) => {
                speechService.triggerHaptic('light');
                setCameraConsent(val);
              }}
              trackColor={{ false: COLORS.border, true: COLORS.terracotta }}
              thumbColor={cameraConsent ? COLORS.surface : COLORS.creamMuted}
            />
          </View>
        </View>

        {/* Microphone */}
        <View style={styles.consentCard}>
          <View style={styles.consentHeader}>
            <Text style={styles.cardEmoji}>🎙️</Text>
            <View style={styles.cardTitleCol}>
              <Text style={styles.cardTitle}>{t('mic', { ns: 'consent' })}</Text>
              <Text style={styles.cardDesc}>
                {t('micPermission', { ns: 'consent' })}
              </Text>
            </View>
            <Switch
              value={micConsent}
              onValueChange={(val) => {
                speechService.triggerHaptic('light');
                setMicConsent(val);
              }}
              trackColor={{ false: COLORS.border, true: COLORS.terracotta }}
              thumbColor={micConsent ? COLORS.surface : COLORS.creamMuted}
            />
          </View>
        </View>

        {/* Multimodal AI */}
        <View style={[styles.consentCard, styles.aiCard]}>
          <View style={styles.consentHeader}>
            <Text style={styles.cardEmoji}>✨</Text>
            <View style={styles.cardTitleCol}>
              <Text style={[styles.cardTitle, styles.aiTitle]}>
                {t('ai', { ns: 'consent' })}
              </Text>
              <Text style={styles.cardDesc}>
                {t('aiPermission', { ns: 'consent' })}
              </Text>
            </View>
            <Switch
              value={aiConsent}
              onValueChange={(val) => {
                speechService.triggerHaptic('light');
                setAiConsent(val);
              }}
              trackColor={{ false: COLORS.border, true: COLORS.aiTeal }}
              thumbColor={aiConsent ? COLORS.surface : COLORS.creamMuted}
            />
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <Button
          title={t('agreeAndContinue', { ns: 'consent' }) + ' →'}
          variant="green"
          size="large"
          onPress={handleAgreeAndContinue}
          accessibilityLabel="Agree to permissions and proceed to profile"
        />
      </View>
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
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  header: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  badge: {
    color: COLORS.deepGreen,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: SPACING.sm,
  },
  readAloudCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamMuted,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.terracottaLight,
    marginBottom: SPACING.md,
    minHeight: 56,
  },
  readAloudIcon: {
    fontSize: 26,
    marginRight: SPACING.sm,
  },
  readAloudTextCol: {
    flex: 1,
  },
  readAloudTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  readAloudDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  consentList: {
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  consentCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  aiCard: {
    borderColor: COLORS.aiTeal,
    backgroundColor: COLORS.creamSurface,
  },
  consentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardEmoji: {
    fontSize: 26,
    marginRight: SPACING.sm,
  },
  cardTitleCol: {
    flex: 1,
    marginRight: SPACING.xs,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  aiTitle: {
    color: COLORS.aiTealDark,
  },
  cardDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  footer: {
    marginTop: SPACING.sm,
  },
});
