import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';

export default function InsightsScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>📊 {t('insights', { ns: 'artisan' })} & Fair Wages</Text>
      <Text style={styles.subtext}>
        {lang === 'ta'
          ? 'வெளிப்படையான வருமானம் மற்றும் சந்தை விலை அறிக்கை'
          : lang === 'hi'
          ? 'पारदर्शी आय और बाज़ार मूल्य रिपोर्ट'
          : 'Artisan Growth & Wage Parity Report'}
      </Text>

      {/* 1. Total Earnings Highlight */}
      <View style={styles.earningsCard}>
        <Text style={styles.earningsLabel}>
          {lang === 'ta' ? 'மொத்த வருவாய்' : lang === 'hi' ? 'कुल संचित कमाई' : 'Total Earnings'}
        </Text>
        <Text style={styles.earningsValue}>₹45,440</Text>
        <Text style={styles.earningsSub}>
          {lang === 'ta'
            ? 'கடந்த 30 நாட்களில் 60 பொருட்கள் விற்கப்பட்டன'
            : lang === 'hi'
            ? 'पिछले 30 दिनों में 60 इकाइयां बिकीं'
            : '60 items sold in past 30 days'}
        </Text>
      </View>

      {/* 2. Fair Wage Comparison */}
      <View style={styles.wageCard}>
        <Text style={styles.cardTitle}>
          {lang === 'ta' ? '⚖️ நியாயமான ஊதிய தாக்கம்' : lang === 'hi' ? '⚖️ उचित पारिश्रमिक प्रभाव' : '⚖️ Fair Wage Impact'}
        </Text>
        <View style={styles.comparisonRow}>
          <View style={styles.compBox}>
            <Text style={styles.compTitle}>
              {lang === 'ta' ? 'ஆர்டிஃபெக்ஸ் வீதம்' : lang === 'hi' ? 'Artifex दर' : 'Artifex Rate'}
            </Text>
            <Text style={[styles.compValue, { color: COLORS.actionGreen }]}>₹95 / hr</Text>
            <Text style={styles.compHint}>
              {lang === 'ta' ? 'குறைந்தபட்ச வாழ்க்கை ஊதியம்' : lang === 'hi' ? 'न्यूनतम गरिमामय वेतन' : 'Living Wage Guarantee'}
            </Text>
          </View>
          <View style={styles.compDivider} />
          <View style={styles.compBox}>
            <Text style={styles.compTitle}>
              {lang === 'ta' ? 'இடைத்தரகர் வீதம்' : lang === 'hi' ? 'बिचौलिया दर' : 'Middleman Rate'}
            </Text>
            <Text style={[styles.compValue, { color: COLORS.actionRed }]}>₹40 / hr</Text>
            <Text style={styles.compHint}>
              {lang === 'ta' ? 'பாரம்பரிய சுரண்டல் வீதம்' : lang === 'hi' ? 'पारंपरिक शोषण दर' : 'Traditional Exploit Rate'}
            </Text>
          </View>
        </View>
        <View style={styles.impactHighlight}>
          <Text style={styles.impactText}>
            {lang === 'ta'
              ? '🎉 இடைத்தரகர்களை விட 2.38 மடங்கு கூடுதல் வருவாய் ஈட்டியுள்ளீர்கள்!'
              : lang === 'hi'
              ? '🎉 आपने बिचौलियों की तुलना में 2.38x अधिक पारिश्रमिक अर्जित किया!'
              : '🎉 You earned 2.38x more income compared to middlemen channels!'}
          </Text>
        </View>
      </View>

      {/* 3. Craft Market Trends */}
      <View style={styles.trendsCard}>
        <Text style={styles.cardTitle}>
          {lang === 'ta' ? '📈 சந்தை தேவை போக்குகள்' : lang === 'hi' ? '📈 मांग रुझान' : '📈 Market Demand Trends'}
        </Text>
        <View style={styles.trendItem}>
          <Text style={styles.trendName}>Madhubani Tree of Life</Text>
          <Text style={styles.trendDemand}>
            {lang === 'ta' ? 'அதிக தேவை 🔥' : lang === 'hi' ? 'उच्च मांग 🔥' : 'High Demand 🔥'}
          </Text>
        </View>
        <View style={styles.trendItem}>
          <Text style={styles.trendName}>Channapatna Wooden Toys</Text>
          <Text style={styles.trendDemand}>
            {lang === 'ta' ? 'ஏற்றுமதி தேவை அதிகரிப்பு 🚀' : lang === 'hi' ? 'अत्यधिक मांग 🚀' : 'Export Surge 🚀'}
          </Text>
        </View>
        <View style={styles.trendItem}>
          <Text style={styles.trendName}>Natural Indigo Textiles</Text>
          <Text style={styles.trendDemand}>
            {lang === 'ta' ? 'நிலையான தேவை ✓' : lang === 'hi' ? 'स्थिर मांग ✓' : 'Stable Demand ✓'}
          </Text>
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
    gap: SPACING.md,
  },
  header: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '900',
  },
  subtext: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  earningsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  earningsLabel: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  earningsValue: {
    color: COLORS.turmeric,
    fontSize: 38,
    fontWeight: '900',
    marginVertical: SPACING.xs,
  },
  earningsSub: {
    color: COLORS.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
  wageCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: SPACING.md,
  },
  comparisonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  compBox: {
    alignItems: 'center',
    flex: 1,
  },
  compDivider: {
    width: 1,
    height: 50,
    backgroundColor: COLORS.border,
  },
  compTitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  compValue: {
    fontSize: 22,
    fontWeight: '900',
    marginVertical: 4,
  },
  compHint: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  impactHighlight: {
    marginTop: SPACING.md,
    backgroundColor: '#064E3B',
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  impactText: {
    color: '#A7F3D0',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  trendsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  trendItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceHighlight,
  },
  trendName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  trendDemand: {
    color: COLORS.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
});
