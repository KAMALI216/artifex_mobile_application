import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Switch } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { Button } from '@/components/Button';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';

export default function OnboardingScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const role = useAuthStore((state) => state.role) || 'artisan';
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const completeOnboarding = useAuthStore((state) => state.completeOnboarding);

  const [fullName, setFullName] = useState(
    role === 'artisan'
      ? (selectedLanguage === 'ta' ? 'செல்வம்' : selectedLanguage === 'hi' ? 'रामेश्वर कुमार' : 'Rameshwar Kumar')
      : 'Crafts International'
  );
  const [craftType, setCraftType] = useState(
    selectedLanguage === 'ta' ? 'மண்பாண்டக் கலை' : selectedLanguage === 'hi' ? 'टेराकोटा मिट्टी कला' : 'Terracotta Craft'
  );
  const [craftCluster, setCraftCluster] = useState(
    selectedLanguage === 'ta' ? 'மதுரை, தமிழ்நாடு' : selectedLanguage === 'hi' ? 'गोरखपुर, उत्तर प्रदेश' : 'Gorakhpur, Uttar Pradesh'
  );
  const [businessName, setBusinessName] = useState('Heritage Crafts India');
  const [city, setCity] = useState(
    selectedLanguage === 'ta' ? 'சென்னை' : selectedLanguage === 'hi' ? 'नई दिल्ली' : 'New Delhi'
  );
  const [analyticsOptOut, setAnalyticsOptOut] = useState(false);
  const [loading, setLoading] = useState(false);

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? 'தயவுசெய்து உங்கள் சுயவிவரத்தை முடிக்கவும். உங்கள் பெயர் மற்றும் விவரங்களை உள்ளிடவும். பின்னர் பயன்பாட்டைத் தொடங்கவும்.'
      : selectedLanguage === 'hi'
      ? 'कृपया अपनी प्रोफ़ाइल पूरी करें। अपना नाम और शिल्प विवरण दर्ज करें ताकि आपका डिजिटल पहचान पत्र तैयार हो सके।'
      : 'Please complete your profile. Enter your name and craft details to create your digital identity.';

  const handleFinish = async () => {
    speechService.triggerHaptic('success');
    setLoading(true);

    try {
      await completeOnboarding({
        full_name: fullName,
        analytics_opt_out: analyticsOptOut,
        state: role === 'artisan' ? (selectedLanguage === 'ta' ? 'Tamil Nadu' : 'Uttar Pradesh') : 'Delhi',
        district: role === 'artisan' ? (selectedLanguage === 'ta' ? 'Madurai' : 'Gorakhpur') : 'Central Delhi',
      });

      if (role === 'buyer') {
        router.replace('/(buyer)');
      } else {
        router.replace('/(artisan)');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Text style={styles.badge}>
          {role === 'artisan' ? t('artisanProfile', { ns: 'auth' }) : t('buyerProfile', { ns: 'auth' })}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>{t('onboardingTitle', { ns: 'auth' })}</Text>
        <Text style={styles.subtitle}>
          {role === 'artisan'
            ? t('artisanOnboardSub', { ns: 'auth' })
            : t('buyerOnboardSub', { ns: 'auth' })}
        </Text>
      </View>

      <View style={styles.card}>
        {/* Full Name */}
        <View style={styles.formGroup}>
          <Text style={styles.label}>{t('fullName', { ns: 'auth' })} *</Text>
          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder={selectedLanguage === 'ta' ? 'பெயரை உள்ளிடவும்' : selectedLanguage === 'hi' ? 'नाम दर्ज करें' : 'Enter full name'}
            placeholderTextColor={COLORS.textMuted}
            accessibilityLabel="Full Name Input"
          />
        </View>

        {role === 'artisan' ? (
          <>
            {/* Primary Craft */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>{t('craftType', { ns: 'auth' })}</Text>
              <TextInput
                style={styles.input}
                value={craftType}
                onChangeText={setCraftType}
                placeholder={selectedLanguage === 'ta' ? 'எ.கா: மண்பாண்டம், பட்டு' : selectedLanguage === 'hi' ? 'जैसे: टेराकोटा, मधुबनी' : 'e.g. Terracotta, Handloom'}
                placeholderTextColor={COLORS.textMuted}
                accessibilityLabel="Primary Craft Type Input"
              />
            </View>

            {/* Cluster / Region */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>{t('craftCluster', { ns: 'auth' })}</Text>
              <TextInput
                style={styles.input}
                value={craftCluster}
                onChangeText={setCraftCluster}
                placeholder={selectedLanguage === 'ta' ? 'எ.கா: மதுரை, தமிழ்நாடு' : selectedLanguage === 'hi' ? 'जैसे: गोरखपुर, उत्तर प्रदेश' : 'e.g. Gorakhpur, UP'}
                placeholderTextColor={COLORS.textMuted}
                accessibilityLabel="Artisan Cluster Input"
              />
            </View>
          </>
        ) : (
          <>
            {/* Business / Brand Name */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>{t('businessName', { ns: 'auth' })}</Text>
              <TextInput
                style={styles.input}
                value={businessName}
                onChangeText={setBusinessName}
                placeholder={selectedLanguage === 'ta' ? 'எ.கா: இண்டஸ் கைவினை' : selectedLanguage === 'hi' ? 'जैसे: इंडस क्राफ्ट्स' : 'e.g. Indus Crafts Ltd'}
                placeholderTextColor={COLORS.textMuted}
                accessibilityLabel="Business Name Input"
              />
            </View>

            {/* Operating City */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>{t('city', { ns: 'auth' })}</Text>
              <TextInput
                style={styles.input}
                value={city}
                onChangeText={setCity}
                placeholder={selectedLanguage === 'ta' ? 'எ.கா: சென்னை, மதுரை' : selectedLanguage === 'hi' ? 'जैसे: नई दिल्ली, मुंबई' : 'e.g. New Delhi, Mumbai'}
                placeholderTextColor={COLORS.textMuted}
                accessibilityLabel="City Input"
              />
            </View>
          </>
        )}

        {/* Analytics Opt-Out Setting */}
        <View style={styles.optOutRow}>
          <View style={styles.optOutTextCol}>
            <Text style={styles.optOutTitle}>
              {selectedLanguage === 'ta'
                ? 'தனியுரிமை: பகுப்பாய்வு விலகல்'
                : selectedLanguage === 'hi'
                ? 'गोपनीयता: विश्लेषिकी ऑप्ट-आउट'
                : 'Privacy: Analytics Opt-Out'}
            </Text>
            <Text style={styles.optOutDesc}>
              {selectedLanguage === 'ta'
                ? 'பயன்பாட்டுத் தரவைப் பகிர வேண்டாம்'
                : selectedLanguage === 'hi'
                ? 'ऐप उपयोग डेटा साझा न करें'
                : 'Do not share app usage telemetry'}
            </Text>
          </View>
          <Switch
            value={analyticsOptOut}
            onValueChange={(val) => {
              speechService.triggerHaptic('light');
              setAnalyticsOptOut(val);
            }}
            trackColor={{ false: COLORS.border, true: COLORS.deepGreen }}
            thumbColor={analyticsOptOut ? COLORS.surface : COLORS.creamMuted}
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Button
          title={t('confirm', { ns: 'common' }) + ' →'}
          variant="primary"
          size="large"
          loading={loading}
          onPress={handleFinish}
          accessibilityLabel="Finish setup and start application"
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
  badge: {
    backgroundColor: COLORS.terracottaLight,
    color: COLORS.terracottaDark,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    fontWeight: '800',
    fontSize: 12,
  },
  header: {
    alignItems: 'center',
    marginBottom: SPACING.lg,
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  formGroup: {
    gap: SPACING.xs,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  input: {
    minHeight: 52,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    paddingHorizontal: SPACING.md,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  optOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  optOutTextCol: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  optOutTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  optOutDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  footer: {
    marginTop: SPACING.xs,
  },
});
