import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  Image,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { formatCurrency } from '../i18n';
import { speechService } from '../services/speech';

export interface BreakdownDisplayItem {
  key: string;
  label: string;
  amount: number;
  pct: number;
  color: string;
  icon: string;
}

export interface ShapChipItem {
  icon: string;
  headline: string;
  description?: string;
  impactInr?: number;
}

export interface ComparableItem {
  id: string;
  title: string;
  priceInr: number;
  craftName?: string;
  artisanName?: string;
  rating?: number;
  photoUrl?: string;
}

export interface HistogramBin {
  binStart: number;
  binEnd: number;
  count: number;
  isUserPriceBin?: boolean;
}

export interface PriceBreakdownCardProps {
  recommendedPrice: number;
  materialCost: number;
  labourHours: number;
  labourRateHr: number;
  heritageFactor?: number;
  marketPrice?: number;
  packagingCost?: number;
  deliveryCost?: number;
  desiredMarginPct?: number;
  marginAmount?: number;
  marketPositionLabel?: string; // "Market Aligned" | "Below market" | "Premium"
  breakdownItems?: BreakdownDisplayItem[];
  shapReasons?: ShapChipItem[];
  counterfactual?: string;
  comparables?: ComparableItem[];
  histogram?: HistogramBin[];
  language?: string;
  onAccept?: () => void;
  onOverride?: () => void;
}

export const PriceBreakdownCard: React.FC<PriceBreakdownCardProps> = ({
  recommendedPrice,
  materialCost,
  labourHours,
  labourRateHr,
  heritageFactor = 0,
  marketPrice,
  packagingCost = 50,
  deliveryCost = 25,
  desiredMarginPct = 25,
  marginAmount,
  marketPositionLabel = 'Market Aligned',
  breakdownItems,
  shapReasons,
  counterfactual,
  comparables = [],
  histogram = [],
  language = 'hi',
  onAccept,
  onOverride,
}) => {
  const [showMarketComparison, setShowMarketComparison] = useState(false);

  // Fallback default calculation if breakdownItems not provided
  const packagingTotal = packagingCost + deliveryCost;
  const calculatedLabour = labourHours * labourRateHr;
  const computedMargin = marginAmount ?? (recommendedPrice - (materialCost + calculatedLabour + packagingTotal));

  // Deck default items: Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188
  const defaultItems: BreakdownDisplayItem[] = [
    {
      key: 'materials',
      label: 'Materials',
      amount: materialCost,
      pct: recommendedPrice > 0 ? Math.round((materialCost / recommendedPrice) * 100) : 30,
      color: '#B85D3B', // Terracotta
      icon: '🌿',
    },
    {
      key: 'labour',
      label: 'Labour',
      amount: Math.round(calculatedLabour),
      pct: recommendedPrice > 0 ? Math.round((calculatedLabour / recommendedPrice) * 100) : 35,
      color: '#2D5A43', // Deep Green
      icon: '⏳',
    },
    {
      key: 'packaging',
      label: 'Packaging',
      amount: Math.round(packagingTotal),
      pct: recommendedPrice > 0 ? Math.round((packagingTotal / recommendedPrice) * 100) : 10,
      color: '#D4A373', // Clay Gold
      icon: '📦',
    },
    {
      key: 'margin',
      label: 'Margin',
      amount: Math.round(computedMargin),
      pct: recommendedPrice > 0 ? Math.round((computedMargin / recommendedPrice) * 100) : 25,
      color: '#4A6FA5', // Indigo Slate
      icon: '✨',
    },
  ];

  const items = breakdownItems || defaultItems;

  const defaultReasons: ShapChipItem[] = [
    { icon: '⏳', headline: `${labourHours} hrs artisan handcrafting` },
    { icon: '🌿', headline: 'Authentic pure craft materials' },
    { icon: '📦', headline: 'Protective handicraft packaging' },
  ];

  const reasons = shapReasons || defaultReasons;

  const handleSpeak = () => {
    speechService.triggerHaptic('light');
    const msg =
      language === 'ta'
        ? `பரிந்துரைக்கப்பட்ட விலை ₹${recommendedPrice}. மூலப்பொருள் ₹${materialCost}, கைவினைஞர் உழைப்பு ₹${Math.round(calculatedLabour)}, மற்றும் பேக்கேஜிங் ₹${Math.round(packagingTotal)}.`
        : language === 'hi'
        ? `सुझाया गया मूल्य ₹${recommendedPrice} है। यह बाज़ार के अनुरूप है। कच्चा माल ₹${materialCost}, कारीगर श्रम ₹${Math.round(calculatedLabour)}, और पैकेजिंग ₹${Math.round(packagingTotal)} है।`
        : `Suggested price is ₹${recommendedPrice}. Raw materials ₹${materialCost}, artisan labor ₹${Math.round(calculatedLabour)}, and packaging ₹${Math.round(packagingTotal)}.`;
    speechService.speak(msg, language);
  };

  return (
    <View style={styles.card}>
      {/* 1. Header with Badge & Recommended Price */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={styles.badgeRow}>
            <Text style={styles.badge}>Fair Wage Certified ✨</Text>
            <View style={styles.marketPositionPill}>
              <Text style={styles.marketPositionText}>
                {recommendedPrice >= 700 ? '↑' : '·'} {marketPositionLabel}
              </Text>
            </View>
          </View>

          <Text style={styles.headlineTitle}>
            Suggested Price {formatCurrency(recommendedPrice, language)}
          </Text>
        </View>

        <TouchableOpacity
          accessibilityLabel={language === 'ta' ? 'விலை விவரங்களைக் கேளுங்கள்' : language === 'hi' ? 'मूल्य विवरण सुनें' : 'Listen to price breakdown'}
          onPress={handleSpeak}
          style={styles.speakerBtn}
        >
          <Text style={{ fontSize: 22 }}>🔊</Text>
        </TouchableOpacity>
      </View>

      {/* 2. Visual Donut / Segmented Progress Bar */}
      <View style={styles.donutBarContainer}>
        {items.map((item) => (
          <View
            key={item.key}
            style={[
              styles.donutSegment,
              {
                flex: Math.max(1, item.pct),
                backgroundColor: item.color,
              },
            ]}
          />
        ))}
      </View>

      {/* 3. Breakdown List with Coloured Dots */}
      <View style={styles.breakdownList}>
        {items.map((item) => (
          <View key={item.key} style={styles.breakdownRow}>
            <View style={styles.dotAndLabel}>
              <View style={[styles.colorDot, { backgroundColor: item.color }]} />
              <Text style={styles.componentName}>{item.label}</Text>
              <Text style={styles.componentPct}>{item.pct}%</Text>
            </View>
            <Text style={styles.componentAmount}>
              {formatCurrency(item.amount, language)}
            </Text>
          </View>
        ))}
      </View>

      {/* 4. Plain Language Reasons (SHAP Icon Chips) */}
      <View style={styles.reasonsContainer}>
        <Text style={styles.reasonsTitle}>
          {language === 'ta' ? 'வெளிப்படையான விலை காரணிகள்:' : language === 'hi' ? 'पारदर्शी मूल्य निर्धारण कारक:' : 'Transparent Pricing Factors:'}
        </Text>
        <View style={styles.chipsRow}>
          {reasons.map((r, idx) => (
            <View key={idx} style={styles.chipPill}>
              <Text style={styles.chipIcon}>{r.icon}</Text>
              <Text style={styles.chipText}>{r.headline}</Text>
            </View>
          ))}
        </View>
        {counterfactual && (
          <View style={styles.counterfactualBox}>
            <Text style={styles.counterfactualText}>💡 {counterfactual}</Text>
          </View>
        )}
      </View>

      {/* 5. View Market Comparison Toggle */}
      <TouchableOpacity
        style={styles.marketToggleBtn}
        onPress={() => setShowMarketComparison(!showMarketComparison)}
      >
        <Text style={styles.marketToggleText}>
          {showMarketComparison
            ? (language === 'ta' ? 'சந்தை ஒப்பீட்டை மறைக்க ▲' : language === 'hi' ? 'बाज़ार तुलना छुपाएं ▲' : 'Hide Market Comparison ▲')
            : (language === 'ta' ? 'சந்தை விலைகளை ஒப்பிட ▼' : language === 'hi' ? 'बाज़ार तुलना देखें ▼' : 'View Market Comparison ▼')}
        </Text>
      </TouchableOpacity>

      {/* 6. Market Comparison Section: Comparables & Histogram */}
      {showMarketComparison && (
        <View style={styles.marketSection}>
          <Text style={styles.marketSectionTitle}>
            {language === 'ta' ? 'இதே போன்ற கைவினைப் பொருட்களின் சந்தை விலை:' : language === 'hi' ? 'समान शिल्पों के बाज़ार मूल्य:' : 'Market Prices for Similar Crafts:'}
          </Text>

          {/* Histogram with Artisan Price Marker */}
          {histogram.length > 0 && (
            <View style={styles.histogramCard}>
              <Text style={styles.histogramLabel}>
                {language === 'ta' ? 'விலை விநியோகம்:' : language === 'hi' ? 'मूल्य वितरण:' : 'Price Distribution:'}
              </Text>
              <View style={styles.histogramBars}>
                {histogram.map((bin, idx) => {
                  const maxCount = Math.max(...histogram.map((b) => b.count), 1);
                  const heightPct = Math.max(15, (bin.count / maxCount) * 60);
                  const isCurrent = bin.isUserPriceBin;

                  return (
                    <View key={idx} style={styles.histCol}>
                      {isCurrent && (
                        <View style={styles.userMarkerPill}>
                          <Text style={styles.userMarkerText}>
                            {language === 'ta' ? 'உங்கள் விலை ' : language === 'hi' ? 'आप ' : 'You '}₹{recommendedPrice}
                          </Text>
                          <Text style={styles.arrowDown}>▼</Text>
                        </View>
                      )}
                      <View
                        style={[
                          styles.histBar,
                          {
                            height: heightPct,
                            backgroundColor: isCurrent ? COLORS.terracotta : COLORS.creamBorder,
                          },
                        ]}
                      />
                      <Text style={styles.histAxisText}>₹{bin.binStart}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Comparables Carousel */}
          {comparables.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carousel}>
              {comparables.map((c) => (
                <View key={c.id} style={styles.compCard}>
                  {c.photoUrl ? (
                    <Image source={{ uri: c.photoUrl }} style={styles.compImage} />
                  ) : null}
                  <Text style={styles.compTitle} numberOfLines={1}>
                    {c.title}
                  </Text>
                  <Text style={styles.compPrice}>{formatCurrency(c.priceInr, language)}</Text>
                  {c.artisanName && (
                    <Text style={styles.compArtisan} numberOfLines={1}>
                      {(language === 'ta' ? 'கைவினைஞர்: ' : language === 'hi' ? 'कारीगर: ' : 'Artisan: ') + c.artisanName}
                    </Text>
                  )}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* 7. Action Buttons: "Use this price" / "Set my own" */}
      <View style={styles.actionsRow}>
        {onOverride && (
          <TouchableOpacity onPress={onOverride} style={styles.overrideBtn}>
            <Text style={styles.overrideText}>
              {language === 'ta' ? 'சொந்த விலையை நிர்ணயிக்க' : language === 'hi' ? 'कस्टम मूल्य तय करें' : 'Set my own price'}
            </Text>
          </TouchableOpacity>
        )}
        {onAccept && (
          <TouchableOpacity onPress={onAccept} style={styles.acceptBtn}>
            <Text style={styles.acceptText}>
              {language === 'ta' ? `விலையை ஏற்கவும் ✓ (₹${recommendedPrice})` : language === 'hi' ? `यह मूल्य स्वीकारें ✓ (₹${recommendedPrice})` : `Accept this price ✓ (₹${recommendedPrice})`}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 2,
    borderColor: COLORS.creamBorder,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    marginVertical: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: 6,
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.deepGreen,
    backgroundColor: COLORS.greenSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  marketPositionPill: {
    backgroundColor: '#EBF3FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  marketPositionText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E58B0',
  },
  headlineTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.deepGreenDark,
  },
  speakerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutBarContainer: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  donutSegment: {
    height: '100%',
  },
  breakdownList: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  dotAndLabel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  componentName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginRight: 6,
  },
  componentPct: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  componentAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reasonsContainer: {
    marginBottom: SPACING.md,
  },
  reasonsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipIcon: {
    fontSize: 13,
    marginRight: 5,
  },
  chipText: {
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  counterfactualBox: {
    marginTop: 8,
    backgroundColor: '#FFF9E6',
    borderLeftWidth: 3,
    borderLeftColor: '#F5A623',
    padding: 8,
    borderRadius: 4,
  },
  counterfactualText: {
    fontSize: 12,
    color: '#8A5D00',
    fontWeight: '500',
  },
  marketToggleBtn: {
    paddingVertical: 8,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.creamBorder,
    marginBottom: SPACING.sm,
  },
  marketToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  marketSection: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  marketSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 8,
  },
  histogramCard: {
    backgroundColor: '#FFF',
    borderRadius: RADIUS.sm,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  histogramLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  histogramBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 75,
    paddingTop: 15,
  },
  histCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  userMarkerPill: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
  },
  userMarkerText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  arrowDown: {
    fontSize: 8,
    color: COLORS.terracotta,
    marginTop: -2,
  },
  histBar: {
    width: 28,
    borderRadius: 4,
  },
  histAxisText: {
    fontSize: 9,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  carousel: {
    marginTop: 6,
  },
  compCard: {
    width: 140,
    backgroundColor: '#FFF',
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
    marginRight: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  compImage: {
    width: '100%',
    height: 70,
    borderRadius: 4,
    marginBottom: 4,
  },
  compTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  compPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreenDark,
  },
  compArtisan: {
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: SPACING.xs,
    gap: SPACING.sm,
  },
  overrideBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overrideText: {
    color: COLORS.terracotta,
    fontWeight: '700',
    fontSize: 13,
  },
  acceptBtn: {
    flex: 1.6,
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
});
