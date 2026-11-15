import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { LanguageChip } from '@/components/LanguageChip';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

export default function LanguageScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const setLanguage = useAuthStore((state) => state.setLanguage);

  const handleSelectLanguage = async (code: string, spokenPrompt: string) => {
    speechService.triggerHaptic('medium');
    await setLanguage(code);
    await speechService.speak(spokenPrompt, code);
  };

  const handleNext = () => {
    speechService.triggerHaptic('success');
    router.push('/(auth)/welcome');
  };

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? 'தயவுசெய்து உங்கள் மொழியைத் தேர்ந்தெடுக்கவும். தொடர கீழே உள்ள பொத்தானைத் தொடவும்.'
      : selectedLanguage === 'hi'
      ? 'कृपया अपनी पसंदीदा भाषा चुनें। भाषा सुनने के लिए किसी भी विकल्प पर टैप करें, फिर आगे बढ़ें।'
      : 'Please choose your preferred language. Tap any option to listen, then proceed.';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Header with Progress and Speak Screen */}
      <View style={styles.topBar}>
        <ProgressSteps totalSteps={5} currentStep={1} />
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      <View style={styles.header}>
        <Text style={styles.badge}>{t('craftCulturePlatform', { ns: 'common' })}</Text>
        <Text style={styles.title}>{t('chooseLanguage', { ns: 'auth' })}</Text>
        <Text style={styles.subtitle}>{t('chooseLanguageSub', { ns: 'auth' })}</Text>
      </View>

      <View style={styles.grid}>
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isSelected = selectedLanguage === lang.code;
          return (
            <LanguageChip
              key={lang.code}
              name={lang.name}
              englishName={lang.englishName}
              isSelected={isSelected}
              onPress={() => handleSelectLanguage(lang.code, lang.spokenPrompt)}
            />
          );
        })}
      </View>

      <View style={styles.footer}>
        <Button
          title={t('next', { ns: 'common' }) + ' →'}
          variant="primary"
          size="large"
          onPress={handleNext}
          accessibilityLabel="Continue to welcome screen"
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
    marginVertical: SPACING.md,
  },
  badge: {
    color: COLORS.terracotta,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 26,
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'space-between',
    marginVertical: SPACING.md,
  },
  footer: {
    marginTop: SPACING.lg,
  },
});
