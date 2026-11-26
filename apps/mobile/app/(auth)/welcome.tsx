import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { ArtifexLogo } from '@/components/ArtifexLogo';

export default function WelcomeScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? 'ஆர்டிஃபெக்ஸ் கைவினை வணிக தளத்திற்கு நல்வரவு. இந்திய கைவினைஞர்களுக்கு நியாயமான விலை மற்றும் நேரடி உலகளாவிய சந்தை. தொடங்க தொடரவும்.'
      : selectedLanguage === 'hi'
        ? 'आर्टिफ़ेक्स शिल्प मंच में आपका स्वागत है। भारतीय कारीगरों के लिए उचित मूल्य और सीधा वैश्विक बाज़ार। शुरू करने के लिए आगे बढ़ें।'
        : 'Welcome to Artifex Craft Commerce. Fair prices and direct global markets for Indian artisans. Tap Next to continue.';

  const handleStart = () => {
    speechService.triggerHaptic('medium');
    router.push('/(auth)/role');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <ProgressSteps totalSteps={5} currentStep={2} />
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      {/* Hero Visual Card */}
      <View style={styles.heroCard}>
        <ArtifexLogo size="md" variant="full" style={{ marginBottom: 10 }} />
        <Text style={styles.tagline}>From Artisan Hands to Global Markets</Text>
        <Text style={styles.title}>{t('welcomeTitle', { ns: 'auth' })}</Text>
        <Text style={styles.subtitle}>{t('welcomeSubtitle', { ns: 'auth' })}</Text>
      </View>

      {/* Value Proposition Cards */}
      <View style={styles.featuresList}>
        <View style={styles.featureItem}>
          <Text style={styles.featureEmoji}>🎙️</Text>
          <View style={styles.featureTextCol}>
            <Text style={styles.featureTitle}>{t('voiceFirstTitle', { ns: 'auth' })}</Text>
            <Text style={styles.featureDesc}>{t('voiceFirstDesc', { ns: 'auth' })}</Text>
          </View>
        </View>

        <View style={styles.featureItem}>
          <Text style={styles.featureEmoji}>⚖️</Text>
          <View style={styles.featureTextCol}>
            <Text style={styles.featureTitle}>{t('fairWageTitle', { ns: 'auth' })}</Text>
            <Text style={styles.featureDesc}>{t('fairWageDesc', { ns: 'auth' })}</Text>
          </View>
        </View>

        <View style={styles.featureItem}>
          <Text style={styles.featureEmoji}>🌐</Text>
          <View style={styles.featureTextCol}>
            <Text style={styles.featureTitle}>{t('directB2bTitle', { ns: 'auth' })}</Text>
            <Text style={styles.featureDesc}>{t('directB2bDesc', { ns: 'auth' })}</Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <Button
          title={t('next', { ns: 'common' }) + ' →'}
          variant="primary"
          size="large"
          onPress={handleStart}
          accessibilityLabel="Proceed to role selection"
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
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    width: '100%',
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.terracottaLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  heroIcon: {
    fontSize: 44,
  },
  logoBadge: {
    color: COLORS.terracotta,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 4,
  },
  tagline: {
    color: COLORS.terracottaDark,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: SPACING.sm,
  },
  featuresList: {
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  featureItem: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  featureEmoji: {
    fontSize: 28,
    marginRight: SPACING.md,
  },
  featureTextCol: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: SPACING.md,
  },
});
