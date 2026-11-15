import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';
import { useAuthStore, UserRole } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { IconCard } from '@/components/IconCard';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

export default function RoleScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const selectedRole = useAuthStore((state) => state.role);
  const setRole = useAuthStore((state) => state.setRole);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);

  const [activeRole, setActiveRole] = useState<UserRole>(selectedRole || 'artisan');

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? 'நீங்கள் எவ்வாறு பயன்படுத்தப் போகிறீர்கள்? நான் கைவினைப் பொருட்களை உருவாக்குகிறேன் அல்லது நான் கைவினைப் பொருட்களை வாங்குகிறேன் என்பதைத் தேர்ந்தெடுக்கவும்.'
      : selectedLanguage === 'hi'
        ? 'आप आर्टिफ़ेक्स का उपयोग कैसे करेंगे? चुनें: मैं कला बनाता हूँ, या मैं कला खरीदता हूँ।'
        : 'How will you use Artifex? Choose: I make crafts, or I buy crafts.';

  const handleSelectRole = (role: UserRole, spokenDesc: string) => {
    speechService.triggerHaptic('medium');
    setActiveRole(role);
    setRole(role);
    speechService.speak(spokenDesc, selectedLanguage);
  };

  const handleNext = () => {
    speechService.triggerHaptic('success');
    setRole(activeRole);
    router.push('/(auth)/login');
  };

  const artisanAudio =
    selectedLanguage === 'ta'
      ? 'நான் கைவினைஞர். எனது தயாரிப்புகளை நேரடியாக விற்க விரும்புகிறேன்.'
      : selectedLanguage === 'hi'
        ? 'मैं कारीगर हूँ। बोलकर अपना सामान सूचीबद्ध करें, उचित दाम पाएं और सीधा थोक बाज़ार में बेचें।'
        : 'I make crafts. Speak your story, get fair price estimates, and sell wholesale.';

  const buyerAudio =
    selectedLanguage === 'ta'
      ? 'நான் வாங்குபவர். உண்மையான கைவினைப் பொருட்களை நேரடியாக வாங்க விரும்புகிறேன்.'
      : selectedLanguage === 'hi'
        ? 'मैं खरीदार हूँ। प्रामाणिक जीआई-टैग शिल्पों को सीधे शिल्पकारों से थोक भाव में खरीदें।'
        : 'I buy crafts. Source authentic GI-certified crafts directly from makers.';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <ProgressSteps totalSteps={5} currentStep={3} />
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      <View style={styles.header}>
        <Text style={styles.badge}>{t('roleSelectionBadge', { ns: 'auth' })}</Text>
        <Text style={styles.title}>{t('selectRole', { ns: 'auth' })}</Text>
        <Text style={styles.subtitle}>{t('roleSelectionSub', { ns: 'auth' })}</Text>
      </View>

      <View style={styles.cardsContainer}>
        <IconCard
          icon="🏺"
          title={t('roleArtisan', { ns: 'auth' })}
          subtitle={t('roleArtisanSub', { ns: 'auth' })}
          badge={t('makers', { ns: 'auth' })}
          isSelected={activeRole === 'artisan'}
          speechPrompt={artisanAudio}
          languageCode={selectedLanguage}
          onPress={() => handleSelectRole('artisan', artisanAudio)}
        />

        <IconCard
          icon="🛍️"
          title={t('roleBuyer', { ns: 'auth' })}
          subtitle={t('roleBuyerSub', { ns: 'auth' })}
          badge={t('buyers', { ns: 'auth' })}
          isSelected={activeRole === 'buyer'}
          speechPrompt={buyerAudio}
          languageCode={selectedLanguage}
          onPress={() => handleSelectRole('buyer', buyerAudio)}
        />
      </View>

      <View style={styles.footer}>
        <Button
          title={t('next', { ns: 'common' }) + ' →'}
          variant="primary"
          size="large"
          onPress={handleNext}
          accessibilityLabel="Continue to authentication"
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
    marginBottom: SPACING.lg,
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
  cardsContainer: {
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  footer: {
    marginTop: SPACING.md,
  },
});
