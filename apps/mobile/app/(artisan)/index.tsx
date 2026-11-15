import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { TextFreeButton } from '@/components/TextFreeButton';

export default function ArtisanHomeScreen() {
  const { t } = useTranslation(['artisan', 'common']);
  const profile = useAuthStore((state) => state.profile);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);

  const artisanName = profile?.full_name || (selectedLanguage === 'ta' ? 'செல்வம்' : selectedLanguage === 'hi' ? 'रामेश्वर जी' : 'Rameshwar Kumar');

  const screenSpeechText =
    selectedLanguage === 'ta'
      ? `வணக்கம் ${artisanName}. உங்கள் கைவினைஞர் முகப்புப் பக்கத்திற்கு நல்வரவு. இன்று மூன்று புதிய ஆர்டர்கள் தயாரிப்பில் உள்ளன. புதிய தயாரிப்பைச் சேர்க்க ஸ்டுடியோவைத் திறக்கவும்.`
      : selectedLanguage === 'hi'
        ? `नमस्ते ${artisanName} जी। आपके कारीगर डैशबोर्ड में आपका स्वागत है। आज आपके 3 ऑर्डर निर्माण में हैं और कुल बिक्री 24,500 रुपये है। नया शिल्प जोड़ने के लिए कैमरा स्टूडियो बटन दबाएं।`
        : `Welcome ${artisanName}. In your artisan dashboard, you have 3 active orders in production and ₹24,500 in today's sales. Tap Launch Camera Studio to add a new craft piece.`;

  const handleLaunchStudio = () => {
    speechService.triggerHaptic('medium');
    router.push('/(artisan)/add-product');
  };

  const handleViewOrders = () => {
    speechService.triggerHaptic('light');
    router.push('/(artisan)/orders');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Welcome Bar */}
      <View style={styles.topBar}>
        <View style={styles.welcomeTextCol}>
          <Text style={styles.welcomeGreeting}>{t('greeting', { ns: 'artisan' })}</Text>
          <Text style={styles.artisanName}>{artisanName}</Text>
          <Text style={styles.clusterTag}>{t('clusterSample', { ns: 'artisan' })}</Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeechText} variant="header" />
      </View>

      {/* Prominent Quick Action: Launch AI Craft Studio */}
      <View style={styles.studioHeroCard}>
        <View style={styles.studioHeader}>
          <View style={styles.aiBadge}>
            <Text style={styles.aiBadgeText}>{t('aiStudioBadge', { ns: 'artisan' })}</Text>
          </View>
          <Text style={styles.speedBadge}>{t('speedBadge', { ns: 'artisan' })}</Text>
        </View>

        <Text style={styles.studioTitle}>{t('startStudio', { ns: 'artisan' })}</Text>
        <Text style={styles.studioDesc}>{t('studioDesc', { ns: 'artisan' })}</Text>

        <View style={styles.studioBtnWrapper}>
          <TextFreeButton
            label={t('launchStudioBtn', { ns: 'artisan' })}
            icon="📸"
            colorCue="green"
            size="large"
            audioPrompt={selectedLanguage === 'ta' ? 'கேமராவைத் திறக்கவும். உங்கள் கைவினைப் பொருளைப் படம் எடுத்து குரலில் விவரிக்கவும்.' : selectedLanguage === 'hi' ? 'कैमरा खोलें। अपने शिल्प की तस्वीर लें और बोलकर विवरण दें।' : 'Open camera. Photograph your craft and speak your heritage story.'}
            language={selectedLanguage}
            onPress={handleLaunchStudio}
          />
        </View>
      </View>

      {/* Metric Stat Cards */}
      <View style={styles.statsGrid}>
        {/* Daily Sales */}
        <TouchableOpacity
          style={styles.statCard}
          onPress={() => {
            speechService.triggerHaptic('light');
            speechService.speak(selectedLanguage === 'ta' ? `இன்றைய விற்பனை: ${formatCurrency(24500, selectedLanguage)}` : selectedLanguage === 'hi' ? `आज की बिक्री: ${formatCurrency(24500, selectedLanguage)}` : `Today sales: ${formatCurrency(24500, selectedLanguage)}`, selectedLanguage);
          }}
          accessibilityLabel="Today's sales 24,500 rupees"
        >
          <Text style={styles.statIcon}>💰</Text>
          <Text style={styles.statValue}>{formatCurrency(24500, selectedLanguage)}</Text>
          <Text style={styles.statLabel}>{t('dailySales', { ns: 'artisan' })}</Text>
        </TouchableOpacity>

        {/* Pending Orders */}
        <TouchableOpacity
          style={[styles.statCard, styles.statCardAccent]}
          onPress={handleViewOrders}
          accessibilityLabel="3 orders in production"
        >
          <Text style={styles.statIcon}>🔨</Text>
          <Text style={[styles.statValue, styles.statValueAccent]}>3</Text>
          <Text style={styles.statLabel}>{t('pendingOrders', { ns: 'artisan' })}</Text>
        </TouchableOpacity>
      </View>

      {/* Active Orders Quick Preview */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>{t('activeWork', { ns: 'common' })}</Text>
        <TouchableOpacity onPress={handleViewOrders}>
          <Text style={styles.seeAllLink}>{t('seeAll', { ns: 'common' })} →</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.orderCard}
        onPress={handleViewOrders}
        accessibilityLabel="Active Order #1042 Terracotta Elephant"
      >
        <View style={styles.orderIconBox}>
          <Text style={styles.orderIcon}>🐘</Text>
        </View>
        <View style={styles.orderInfoCol}>
          <View style={styles.orderTitleRow}>
            <Text style={styles.orderTitle}>{selectedLanguage === 'ta' ? 'மண்பாண்ட யானை சிலை (5 தொகுப்பு)' : selectedLanguage === 'hi' ? 'टेराकोटा हाथी मूर्ति (5 सेट)' : 'Terracotta Elephant Figurine (Set of 5)'}</Text>
            <Text style={styles.orderAmount}>₹12,500</Text>
          </View>
          <Text style={styles.orderBuyer}>{selectedLanguage === 'ta' ? 'வாங்குபவர்: இண்டஸ் ஹெரிட்டேஜ், மும்பை' : selectedLanguage === 'hi' ? 'खरीदार: इंडस हेरिटेज स्टोर्स, मुंबई' : 'Buyer: Indus Heritage Stores, Mumbai'}</Text>
          <View style={styles.orderStageRow}>
            <View style={styles.stageBadge}>
              <Text style={styles.stageText}>🔨 {selectedLanguage === 'ta' ? 'உற்பத்தியில்' : selectedLanguage === 'hi' ? 'निर्माण जारी' : 'In Production'}</Text>
            </View>
            <Text style={styles.dueDateText}>
              {selectedLanguage === 'ta' ? 'மீதமுள்ள நேரம்: 3 நாட்கள்' : selectedLanguage === 'hi' ? 'समय: 3 दिन शेष' : 'Due in: 3 days'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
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
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  welcomeTextCol: {
    flex: 1,
  },
  welcomeGreeting: {
    fontSize: 13,
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  artisanName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: 2,
  },
  clusterTag: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
  },
  studioHeroCard: {
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.terracottaLight,
    marginBottom: SPACING.lg,
  },
  studioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  aiBadge: {
    backgroundColor: COLORS.aiTealSurface,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  aiBadgeText: {
    color: COLORS.aiTealDark,
    fontSize: 12,
    fontWeight: '800',
  },
  speedBadge: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  studioTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginTop: SPACING.xs,
  },
  studioDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  studioBtnWrapper: {
    marginTop: SPACING.xs,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  statCardAccent: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.creamSurface,
  },
  statIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  statValueAccent: {
    color: COLORS.terracottaDark,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  seeAllLink: {
    fontSize: 13,
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  orderCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  orderIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  orderIcon: {
    fontSize: 24,
  },
  orderInfoCol: {
    flex: 1,
  },
  orderTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  orderAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  orderBuyer: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  orderStageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  stageBadge: {
    backgroundColor: COLORS.terracottaLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  stageText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  dueDateText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
