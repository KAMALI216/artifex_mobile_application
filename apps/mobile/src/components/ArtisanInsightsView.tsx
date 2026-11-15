import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface WeeklySalesPoint {
  week: string;
  sales_inr: number;
  orders: number;
}

export interface ProductFunnelItem {
  product_id: string;
  title: string;
  price_inr: number;
  views: number;
  enquiries: number;
  orders: number;
  conversion_rate_pct: number;
  is_best_seller: boolean;
}

export interface DemandTrendItem {
  keyword: string;
  growth_pct: number;
  reason: string;
  urgency: 'high' | 'medium' | 'low';
}

export interface CraftNextItem {
  title: string;
  suggested_price_inr: number;
  estimated_margin_pct: number;
  target_completion_days: number;
  expected_demand_units: number;
}

interface ArtisanInsightsViewProps {
  totalSales?: number;
  totalOrders?: number;
  totalViews?: number;
  salesHistory?: WeeklySalesPoint[];
  productFunnels?: ProductFunnelItem[];
  demandTrends?: DemandTrendItem[];
  whatToCraftNext?: CraftNextItem[];
  yourPrice?: number;
  marketAvgPrice?: number;
  marketPriceRange?: { min: number; max: number };
  weeklySummaryText?: string;
  preferredLanguage?: string;
  onRefresh?: () => void;
}

export const ArtisanInsightsView: React.FC<ArtisanInsightsViewProps> = ({
  totalSales = 68400,
  totalOrders = 18,
  totalViews = 342,
  salesHistory = [
    { week: 'W1', sales_inr: 12000, orders: 3 },
    { week: 'W2', sales_inr: 16500, orders: 4 },
    { week: 'W3', sales_inr: 18900, orders: 5 },
    { week: 'W4', sales_inr: 21000, orders: 6 },
  ],
  productFunnels = [
    {
      product_id: 'p-1',
      title: 'Terracotta Kalash',
      price_inr: 750,
      views: 180,
      enquiries: 24,
      orders: 12,
      conversion_rate_pct: 6.7,
      is_best_seller: true,
    },
    {
      product_id: 'p-2',
      title: 'Terracotta Elephant',
      price_inr: 2500,
      views: 162,
      enquiries: 14,
      orders: 6,
      conversion_rate_pct: 3.7,
      is_best_seller: false,
    },
  ],
  demandTrends = [
    {
      keyword: 'Festive Kalash Sets',
      growth_pct: 48,
      reason: 'Diwali and temple ceremonies',
      urgency: 'high',
    },
    {
      keyword: 'Black Soil Miniature Horses',
      growth_pct: 32,
      reason: 'Interior boutique wholesale enquiries',
      urgency: 'medium',
    },
  ],
  whatToCraftNext = [
    {
      title: 'Decorative Festive Kalash',
      suggested_price_inr: 850,
      estimated_margin_pct: 35,
      target_completion_days: 2,
      expected_demand_units: 30,
    },
  ],
  yourPrice = 750,
  marketAvgPrice = 720,
  marketPriceRange = { min: 650, max: 800 },
  weeklySummaryText = 'Your workshop achieved 68,400 INR in fair wage sales this month with 34% growth in cluster demand.',
  preferredLanguage = 'hi',
  onRefresh,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleSpeakSummary = async () => {
    speechService.triggerHaptic('medium');
    if (isSpeaking) {
      await speechService.stop();
      setIsSpeaking(false);
    } else {
      setIsSpeaking(true);
      speechService.speak(weeklySummaryText, preferredLanguage);
    }
  };

  const priceVariancePct = Math.round(((yourPrice - marketAvgPrice) / marketAvgPrice) * 100);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} testID="artisan-insights-view">
      {/* Header & Voice Readout Bar */}
      <View style={styles.headerRow}>
        <View style={styles.headerTitleBox}>
          <Text style={styles.title}>Craft Business Insights</Text>
          <Text style={styles.subtitle}>Data-driven growth for your workshop</Text>
        </View>

        <TouchableOpacity
          testID="listen-weekly-summary-btn"
          style={[styles.ttsButton, isSpeaking && styles.ttsButtonActive]}
          onPress={handleSpeakSummary}
        >
          <Text style={styles.ttsIcon}>{isSpeaking ? '⏹️' : '🔊'}</Text>
          <Text style={styles.ttsText}>{isSpeaking ? 'Stop' : 'Listen'}</Text>
        </TouchableOpacity>
      </View>

      {/* Voice Summary Narrative Card */}
      <View style={styles.summaryCard} testID="weekly-narrative-card">
        <Text style={styles.summaryLabel}>Weekly Audio Summary ({preferredLanguage.toUpperCase()})</Text>
        <Text style={styles.summaryText}>"{weeklySummaryText}"</Text>
      </View>

      {/* Key Metric Tiles */}
      <View style={styles.tilesRow}>
        <View style={styles.metricTile}>
          <Text style={styles.tileLabel}>Total Sales</Text>
          <Text style={styles.tileValue}>₹{totalSales.toLocaleString()}</Text>
          <Text style={styles.tileGrowth}>▲ 18% this month</Text>
        </View>

        <View style={styles.metricTile}>
          <Text style={styles.tileLabel}>Orders Placed</Text>
          <Text style={styles.tileValue}>{totalOrders}</Text>
          <Text style={styles.tileMeta}>{totalViews} total views</Text>
        </View>
      </View>

      {/* 1. Sales & Orders History Bar Chart */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>Weekly Sales Trend</Text>
        <View style={styles.chartContainer} testID="sales-trend-chart">
          {salesHistory.map((pt, idx) => {
            const maxVal = Math.max(...salesHistory.map((s) => s.sales_inr), 1);
            const heightPct = Math.max(15, Math.round((pt.sales_inr / maxVal) * 100));

            return (
              <View key={idx} style={styles.barCol}>
                <Text style={styles.barValueText}>₹{Math.round(pt.sales_inr / 1000)}k</Text>
                <View style={styles.barPill}>
                  <View style={[styles.barFill, { height: `${heightPct}%` }]} />
                </View>
                <Text style={styles.barLabel}>{pt.week.replace('Week ', 'W')}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* 2. Product Conversion Funnel */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>Product Funnels (Views → Orders)</Text>
        {productFunnels.map((item) => (
          <View key={item.product_id} style={styles.funnelItem} testID={`product-funnel-${item.product_id}`}>
            <View style={styles.funnelHeader}>
              <Text style={styles.productTitle}>{item.title}</Text>
              {item.is_best_seller && (
                <View style={styles.bestSellerBadge}>
                  <Text style={styles.bestSellerText}>⭐ BEST SELLER</Text>
                </View>
              )}
            </View>

            <View style={styles.funnelStatsRow}>
              <Text style={styles.funnelStat}>👀 {item.views} views</Text>
              <Text style={styles.funnelArrow}>→</Text>
              <Text style={styles.funnelStat}>💬 {item.enquiries} inquiries</Text>
              <Text style={styles.funnelArrow}>→</Text>
              <Text style={[styles.funnelStat, styles.boldStat]}>📦 {item.orders} orders</Text>
              <Text style={styles.conversionBadge}>{item.conversion_rate_pct}% conv</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 3. Your Price vs Market Gauge */}
      <View style={styles.sectionCard} testID="pricing-intelligence-gauge">
        <Text style={styles.sectionHeading}>Your Price vs Market Benchmark</Text>
        <View style={styles.gaugeContainer}>
          <View style={styles.gaugeMetricsRow}>
            <View>
              <Text style={styles.gaugeLabel}>Your Product Price</Text>
              <Text style={styles.yourPriceValue}>₹{yourPrice}</Text>
            </View>
            <View style={styles.alignRight}>
              <Text style={styles.gaugeLabel}>Jaipur Cluster Avg</Text>
              <Text style={styles.marketAvgValue}>₹{marketAvgPrice}</Text>
            </View>
          </View>

          {/* Range Slider Visualization */}
          <View style={styles.rangeBarBg}>
            <View style={styles.rangeBarFill} />
            <View style={[styles.markerPin, { left: '45%' }]}>
              <Text style={styles.markerPinText}>YOU</Text>
            </View>
          </View>

          <View style={styles.rangeLabelsRow}>
            <Text style={styles.rangeBound}>Min: ₹{marketPriceRange.min}</Text>
            <Text style={styles.varianceText}>
              {priceVariancePct <= 0
                ? `${Math.abs(priceVariancePct)}% below average (High Value)`
                : `${priceVariancePct}% above average (Premium Craft)`}
            </Text>
            <Text style={styles.rangeBound}>Max: ₹{marketPriceRange.max}</Text>
          </View>
        </View>
      </View>

      {/* 4. Demand Rising Near You */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>Demand Rising Near You</Text>
        {demandTrends.map((trend, idx) => (
          <View key={idx} style={styles.demandCard} testID={`demand-trend-${idx}`}>
            <View style={styles.demandHeader}>
              <Text style={styles.demandKeyword}>{trend.keyword}</Text>
              <View style={styles.growthBadge}>
                <Text style={styles.growthBadgeText}>+{trend.growth_pct}%</Text>
              </View>
            </View>
            <Text style={styles.demandReason}>{trend.reason}</Text>
          </View>
        ))}
      </View>

      {/* 5. What to Craft Next Recommendations */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>What to Craft Next (High Margin Gaps)</Text>
        {whatToCraftNext.map((rec, idx) => (
          <View key={idx} style={styles.craftNextCard} testID={`craft-next-rec-${idx}`}>
            <Text style={styles.recTitle}>{rec.title}</Text>
            <View style={styles.recMetricsRow}>
              <Text style={styles.recMetric}>💰 Target: ₹{rec.suggested_price_inr}</Text>
              <Text style={styles.recMetric}>📈 Margin: {rec.estimated_margin_pct}%</Text>
              <Text style={styles.recMetric}>⏳ In: {rec.target_completion_days} days</Text>
            </View>
          </View>
        ))}
      </View>

      {onRefresh && (
        <TouchableOpacity
          testID="refresh-insights-btn"
          style={styles.refreshBtn}
          onPress={onRefresh}
        >
          <Text style={styles.refreshText}>🔄 Refresh Insights</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  headerTitleBox: {
    flex: 1,
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  ttsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.aiTeal,
    paddingVertical: 6,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
    gap: 4,
  },
  ttsButtonActive: {
    backgroundColor: COLORS.actionRed,
  },
  ttsIcon: {
    fontSize: 14,
  },
  ttsText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  summaryCard: {
    backgroundColor: COLORS.aiTealSurface,
    borderWidth: 1,
    borderColor: COLORS.aiTealLight,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.aiTealDark,
    marginBottom: 4,
  },
  summaryText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 18,
    fontStyle: 'italic',
  },
  tilesRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  metricTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  tileLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  tileValue: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  tileGrowth: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.actionGreen,
    marginTop: 4,
  },
  tileMeta: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.md,
  },
  sectionHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: 120,
    paddingTop: SPACING.sm,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
  },
  barValueText: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  barPill: {
    width: 20,
    height: 80,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
  },
  barLabel: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 4,
    fontWeight: '600',
  },
  funnelItem: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.xs,
  },
  funnelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  productTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  bestSellerBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  bestSellerText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#92400E',
  },
  funnelStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
  },
  funnelStat: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  funnelArrow: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  boldStat: {
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  conversionBadge: {
    backgroundColor: COLORS.greenSurface,
    color: COLORS.actionGreen,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
    marginLeft: 'auto',
  },
  gaugeContainer: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  gaugeMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  gaugeLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  yourPriceValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  marketAvgValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  rangeBarBg: {
    height: 12,
    backgroundColor: COLORS.creamBorder,
    borderRadius: RADIUS.full,
    position: 'relative',
    marginVertical: SPACING.xs,
  },
  rangeBarFill: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.aiTealSurface,
    borderRadius: RADIUS.full,
  },
  markerPin: {
    position: 'absolute',
    top: -5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  markerPinText: {
    fontSize: 8,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  rangeLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rangeBound: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  varianceText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.actionGreen,
  },
  demandCard: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.xs,
  },
  demandHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  demandKeyword: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  growthBadge: {
    backgroundColor: COLORS.actionGreenLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  growthBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.actionGreen,
  },
  demandReason: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  craftNextCard: {
    backgroundColor: COLORS.surfaceRaised,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.xs,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.aiTeal,
  },
  recTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  recMetricsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  recMetric: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  refreshBtn: {
    alignSelf: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  refreshText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
});
