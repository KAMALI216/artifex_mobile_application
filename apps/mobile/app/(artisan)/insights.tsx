import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { ArtisanInsightsView } from '@/components/ArtisanInsightsView';

export default function ArtisanInsightsScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage);
  const setLanguage = useAuthStore((state) => state.setLanguage);

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'வருவாய் மற்றும் சந்தை நுண்ணறிவு. இந்த மாதம் உங்கள் நியாயமான ஊதிய வருவாய் அறுபத்து எட்டு ஆயிரம் ரூபாய். உங்கள் கைவினைப் பொருட்களுக்கான தேவை முப்பத்து நான்கு சதவீதம் அதிகரித்துள்ளது.'
      : selectedLanguage === 'hi'
      ? 'कमाई और बाज़ार मांग विश्लेषण। इस महीने आपकी उचित पारिश्रमिक कमाई 68,400 रुपये रही। आपके टेराकोटा क्लस्टर की मांग में 34 प्रतिशत की वृद्धि हुई है।'
      : 'Earnings and Market Demand analytics. Your fair wage income this month is sixty-eight thousand four hundred rupees. Regional demand for your craft cluster has grown by thirty-four percent.';

  const handleLanguageChange = async (code: string) => {
    speechService.triggerHaptic('medium');
    await setLanguage(code);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Text style={styles.badge}>
          {selectedLanguage === 'ta'
            ? '📊 AI சந்தை நுண்ணறிவு'
            : selectedLanguage === 'hi'
            ? '📊 एआई बाज़ार अंतर्दृष्टि'
            : '📊 AI Market Insights'}
        </Text>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Phase 10 In-App Growth Insights Component */}
      <ArtisanInsightsView preferredLanguage={selectedLanguage} />

      {/* Fair Wage Income Card */}
      <View style={styles.earningsCard}>
        <Text style={styles.earningsLabel}>
          {selectedLanguage === 'ta'
            ? 'இந்த மாத நியாயமான ஊதிய வருவாய்'
            : selectedLanguage === 'hi'
            ? 'इस महीने की कुल पारिश्रमिक कमाई'
            : 'Fair Wage Earnings This Month'}
        </Text>
        <Text style={styles.earningsAmount}>
          {formatCurrency(68400, selectedLanguage)}
        </Text>
        <Text style={styles.earningsSub}>
          {selectedLanguage === 'ta'
            ? '✓ நிலையான குறைந்தபட்ச ஊதியத்தை விட +42% கூடுதல் வருவாய்'
            : selectedLanguage === 'hi'
            ? '✓ मानक न्यूनतम मजदूरी से +42% अधिक सुरक्षित कमाई'
            : '✓ +42% above statutory minimum living wage'}
        </Text>
      </View>

      {/* Cluster Demand Meter */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>
            {selectedLanguage === 'ta'
              ? 'கிளஸ்டர் சந்தை தேவை'
              : selectedLanguage === 'hi'
              ? 'क्लस्टर बाज़ार मांग'
              : 'Cluster Market Demand'}
          </Text>
          <View style={styles.demandBadge}>
            <Text style={styles.demandBadgeText}>
              {selectedLanguage === 'ta'
                ? 'அதிக தேவை (+34%) 🔥'
                : selectedLanguage === 'hi'
                ? 'उच्च मांग (+34%) 🔥'
                : 'High Demand (+34%) 🔥'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardDesc}>
          {selectedLanguage === 'ta'
            ? 'டெரகோட்டா மற்றும் அலங்கார விளக்குகளுக்கான தேவை பெருநகரங்களில் மிக அதிகமாக உள்ளது.'
            : selectedLanguage === 'hi'
            ? 'गोरखपुर टेराकोटा और सजावटी दीयों की मांग दिल्ली, मुंबई और बंगलुरु के थोक खरीदारों में चरम पर है।'
            : 'Demand for terracotta craft & festive pottery is surging among wholesale buyers in tier-1 metro clusters.'}
        </Text>

        <View style={styles.demandProgressBg}>
          <View style={[styles.demandProgressBar, { width: '84%' }]} />
        </View>
        <View style={styles.progressLabelRow}>
          <Text style={styles.progressLabel}>
            {selectedLanguage === 'ta' ? 'தேவை மதிப்பீடு: 84/100' : selectedLanguage === 'hi' ? 'मांग स्कोर: 84/100' : 'Demand Score: 84/100'}
          </Text>
          <Text style={styles.progressLabel}>
            {selectedLanguage === 'ta' ? 'வழங்கல் இடைவெளி: 16%' : selectedLanguage === 'hi' ? 'सप्लाई गैप: 16%' : 'Supply Gap: 16%'}
          </Text>
        </View>
      </View>

      {/* Market Benchmarks */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta'
            ? 'பிராந்திய விலை வழிகாட்டி'
            : selectedLanguage === 'hi'
            ? 'क्षेत्रीय मूल्य बेंचमार्क'
            : 'Regional Pricing Benchmarks'}
        </Text>
        <View style={styles.benchmarkRow}>
          <Text style={styles.benchLabel}>
            {selectedLanguage === 'ta'
              ? 'டெரகோட்டா அலங்கார யானை'
              : selectedLanguage === 'hi'
              ? 'टेराकोटा सजावटी हाथी'
              : 'Terracotta Decorative Elephant'}
          </Text>
          <Text style={styles.benchValue}>₹2,800 - ₹3,600</Text>
        </View>
        <View style={styles.benchmarkRow}>
          <Text style={styles.benchLabel}>
            {selectedLanguage === 'ta'
              ? 'கைவினை கலசம்'
              : selectedLanguage === 'hi'
              ? 'हस्तनिर्मित कलश'
              : 'Handmade Kalash'}
          </Text>
          <Text style={styles.benchValue}>₹1,500 - ₹2,200</Text>
        </View>
        <View style={styles.benchmarkRow}>
          <Text style={styles.benchLabel}>
            {selectedLanguage === 'ta'
              ? '12 விளக்குகள் தொகுப்பு'
              : selectedLanguage === 'hi'
              ? '12 दीयों का सेट'
              : 'Diya Pack of 12'}
          </Text>
          <Text style={styles.benchValue}>₹500 - ₹800</Text>
        </View>
      </View>

      {/* In-App Language Switcher (Task 3: switchable in Settings/Insights) */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta'
            ? 'மொழியை மாற்றவும்'
            : selectedLanguage === 'hi'
            ? 'भाषा बदलें'
            : 'Change App Language'}
        </Text>
        <Text style={styles.cardDesc}>
          {selectedLanguage === 'ta'
            ? 'ஆதரிக்கப்படும் 11 இந்திய மொழிகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்:'
            : selectedLanguage === 'hi'
            ? 'अपनी सुविधा अनुसार 11 भारतीय भाषाओं में से कभी भी बदलें:'
            : 'Switch between 11 supported Indian languages at any time:'}
        </Text>
        <View style={styles.langGrid}>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langChip, isSelected && styles.langChipActive]}
                onPress={() => handleLanguageChange(lang.code)}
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
    color: COLORS.deepGreen,
    fontWeight: '800',
    fontSize: 14,
  },
  earningsCard: {
    backgroundColor: COLORS.deepGreen,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    marginBottom: SPACING.md,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  earningsLabel: {
    color: COLORS.creamMuted,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  earningsAmount: {
    fontSize: 36,
    fontWeight: '900',
    color: COLORS.textInverse,
    marginVertical: SPACING.xs,
  },
  earningsSub: {
    color: COLORS.actionGreenLight,
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  demandBadge: {
    backgroundColor: COLORS.actionAmberLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  demandBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.actionAmber,
  },
  cardDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginVertical: 4,
  },
  demandProgressBg: {
    height: 10,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  demandProgressBar: {
    height: '100%',
    backgroundColor: COLORS.terracotta,
    borderRadius: RADIUS.full,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  progressLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  benchmarkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamMuted,
  },
  benchLabel: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  benchValue: {
    fontSize: 13,
    color: COLORS.deepGreen,
    fontWeight: '800',
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  langChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 36,
    justifyContent: 'center',
  },
  langChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracottaDark,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langChipTextActive: {
    color: COLORS.textInverse,
  },
});
