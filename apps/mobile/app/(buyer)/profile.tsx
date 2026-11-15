import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';
import { SUPPORTED_LANGUAGES } from '@/i18n';

export default function BuyerProfileScreen() {
  const profile = useAuthStore((state) => state.profile);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const setLanguage = useAuthStore((state) => state.setLanguage);
  const signOut = useAuthStore((state) => state.signOut);

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'வாங்குபவர் கணக்கு மற்றும் அமைப்புகள். உங்கள் வணிக விவரங்கள், பயன்பாட்டு மொழி மற்றும் தனியுரிமை அமைப்புகளை இங்கே மாற்றலாம்.'
      : selectedLanguage === 'hi'
      ? 'खरीदार प्रोफ़ाइल एवं सेटिंग्स। यहाँ आप अपने व्यावसायिक विवरण, पसंदीदा भाषा, और गोपनीयता विकल्प बदल सकते हैं।'
      : 'Buyer profile and settings. Manage business credentials, preferred dialect, and analytics privacy.';

  const handleSignOut = async () => {
    speechService.triggerHaptic('warning');
    await signOut();
    router.replace('/(auth)/language');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Text style={styles.badge}>
          {selectedLanguage === 'ta'
            ? '🏢 வாங்குபவர் சுயவிவரம்'
            : selectedLanguage === 'hi'
            ? '🏢 खरीदार प्रोफ़ाइल'
            : '🏢 Buyer Profile'}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarEmoji}>🛍️</Text>
        </View>
        <Text style={styles.name}>
          {profile?.full_name || (selectedLanguage === 'ta' ? 'அமித் ஷா' : selectedLanguage === 'hi' ? 'अमित शाह' : 'Amit Shah')}
        </Text>
        <Text style={styles.subtext}>
          {selectedLanguage === 'ta'
            ? 'ஹெரிட்டேஜ் கிராஃப்ட்ஸ் இந்தியா'
            : selectedLanguage === 'hi'
            ? 'हेरिटेज क्राफ्ट्स इंडिया प्राइवेट लिमिटेड'
            : 'Heritage Crafts India Pvt. Ltd.'}
        </Text>
        <View style={styles.volumeBand}>
          <Text style={styles.volumeText}>
            {selectedLanguage === 'ta'
              ? 'மொத்த வாங்குபவர் • நிலை 2'
              : selectedLanguage === 'hi'
              ? 'थोक खरीदार • स्तर 2'
              : 'Wholesale Buyer • Tier 2'}
          </Text>
        </View>
      </View>

      {/* Language Switcher */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta' ? 'மொழியை மாற்றவும்' : selectedLanguage === 'hi' ? 'भाषा बदलें' : 'Select Language'}
        </Text>
        <View style={styles.langGrid}>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langChip, isSelected && styles.langChipActive]}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  setLanguage(lang.code);
                }}
                accessibilityLabel={`Switch language to ${lang.englishName}`}
              >
                <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
                  {lang.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Privacy & Settings */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta' ? 'தனியுரிமை & பாதுகாப்பு' : selectedLanguage === 'hi' ? 'गोपनीयता और डेटा सुरक्षा' : 'Privacy & Security'}
        </Text>
        <View style={styles.switchRow}>
          <View style={styles.switchCol}>
            <Text style={styles.switchTitle}>
              {selectedLanguage === 'ta' ? 'பயன்பாட்டு பகுப்பாய்வு பகிரவும்' : selectedLanguage === 'hi' ? 'विश्लेषिकी डेटा साझा करें' : 'Share Usage Analytics'}
            </Text>
            <Text style={styles.switchDesc}>
              {selectedLanguage === 'ta' ? 'செயலி மேம்பாட்டு பகுப்பாய்வு' : selectedLanguage === 'hi' ? 'PostHog & Sentry निदान विश्लेषण' : 'Anonymous performance analytics'}
            </Text>
          </View>
          <Switch
            value={!profile?.analytics_opt_out}
            onValueChange={() => speechService.triggerHaptic('light')}
            trackColor={{ false: COLORS.border, true: COLORS.deepGreen }}
          />
        </View>
      </View>

      {/* Sign Out Button */}
      <View style={styles.footer}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'வெளியேறு 🚪'
              : selectedLanguage === 'hi'
              ? 'लॉगआउट करें 🚪'
              : 'Sign Out 🚪'
          }
          variant="outline"
          size="large"
          onPress={handleSignOut}
          accessibilityLabel="Sign out from account"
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
    paddingBottom: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  badge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.greenSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  avatarEmoji: {
    fontSize: 36,
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtext: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  volumeBand: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: SPACING.sm,
  },
  volumeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  langChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langChipActive: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreenDark,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langChipTextActive: {
    color: COLORS.textInverse,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchCol: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  switchDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  footer: {
    marginTop: SPACING.md,
  },
});
