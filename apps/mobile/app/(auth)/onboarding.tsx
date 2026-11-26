import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Switch, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { Button } from '@/components/Button';
import { ProgressSteps } from '@/components/ProgressSteps';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { UserAvatar } from '@/components/UserAvatar';
import { avatarService } from '@/services/avatarService';
import { ArtifexLogo } from '@/components/ArtifexLogo';

export default function OnboardingScreen() {
  const { t } = useTranslation(['auth', 'common']);
  const role = useAuthStore((state) => state.role) || 'artisan';
  const profile = useAuthStore((state) => state.profile);
  const user = useAuthStore((state) => state.user);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const completeOnboarding = useAuthStore((state) => state.completeOnboarding);

  const [fullName, setFullName] = useState(
    profile?.full_name || ((user?.user_metadata as any)?.full_name as string) || ''
  );
  const [craftType, setCraftType] = useState(profile?.craft_type || '');
  const [craftCluster, setCraftCluster] = useState(profile?.craft_cluster || '');
  const [businessName, setBusinessName] = useState(profile?.business_name || '');
  const [city, setCity] = useState(profile?.city || '');
  const [analyticsOptOut, setAnalyticsOptOut] = useState(profile?.analytics_opt_out ?? false);
  const [loading, setLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url || null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const handlePickPhoto = async () => {
    speechService.triggerHaptic('light');
    setIsUploadingPhoto(true);
    const result = await avatarService.pickFromGallery();
    if (!result.canceled && result.uri) {
      setAvatarUrl(result.uri);
      speechService.triggerHaptic('success');
    } else if (result.error) {
      Alert.alert('Permission Error', result.error);
    }
    setIsUploadingPhoto(false);
  };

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
      const hasComma = craftCluster.includes(',');
      const parsedDistrict = hasComma ? craftCluster.split(',')[0].trim() : (craftCluster.trim() || undefined);
      const parsedState = hasComma ? craftCluster.split(',')[1].trim() : (craftCluster.trim() || undefined);

      await completeOnboarding({
        full_name: fullName.trim() || (role === 'artisan' ? 'Artisan' : 'Buyer'),
        craft_type: craftType.trim() || undefined,
        craft_cluster: craftCluster.trim() || undefined,
        business_name: businessName.trim() || undefined,
        city: city.trim() || undefined,
        analytics_opt_out: analyticsOptOut,
        avatar_url: avatarUrl || undefined,
        state: role === 'artisan' ? (parsedState || undefined) : undefined,
        district: role === 'artisan' ? (parsedDistrict || undefined) : undefined,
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
        <ProgressSteps totalSteps={5} currentStep={5} />
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      <View style={styles.header}>
        <ArtifexLogo size="md" variant="compact" style={styles.logoRow} />
        <Text style={styles.tagline}>From Artisan Hands to Global Markets</Text>
        <Text style={styles.title}>{t('onboardingTitle', { ns: 'auth' })}</Text>
        <Text style={styles.subtitle}>
          {role === 'artisan'
            ? t('artisanOnboardSub', { ns: 'auth' })
            : t('buyerOnboardSub', { ns: 'auth' })}
        </Text>
      </View>

      <View style={styles.card}>
        {/* Profile Avatar & Photo Selector */}
        <View style={styles.avatarPickerRow}>
          <UserAvatar
            avatarUrl={avatarUrl}
            name={fullName}
            role={role}
            size={76}
            showEditBadge={true}
            onPress={handlePickPhoto}
            accessibilityLabel="Pick profile photo"
          />
          <TouchableOpacity
            style={styles.avatarPickerBtn}
            onPress={handlePickPhoto}
            disabled={isUploadingPhoto}
            accessibilityLabel="Upload profile photo"
          >
            {isUploadingPhoto ? (
              <ActivityIndicator size="small" color={COLORS.terracotta} />
            ) : (
              <Text style={styles.avatarPickerBtnText}>
                📷 {avatarUrl ? 'Change Photo' : 'Add Profile Photo (Optional)'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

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
  logoRow: {
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  tagline: {
    color: COLORS.terracottaDark,
    fontSize: 13,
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  avatarPickerRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
    gap: 8,
  },
  avatarPickerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarPickerBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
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
    marginTop: 'auto',
    paddingTop: SPACING.md,
  },
});
