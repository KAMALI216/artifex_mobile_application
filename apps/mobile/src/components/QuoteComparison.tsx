import React from 'react';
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
import { TrustBadge } from '../types/api';

export interface DisplayQuote {
  id: string;
  artisanId: string;
  artisanName: string;
  state: string;
  district: string;
  unitPrice: number;
  totalPrice: number;
  qty: number;
  leadTimeDays: number;
  note?: string;
  rating?: number;
  reviewsCount?: number;
  trustBadge?: TrustBadge;
}

interface QuoteComparisonProps {
  quotes: DisplayQuote[];
  rfqTitle: string;
  onAccept: (quoteId: string) => void;
  onDecline?: (quoteId: string) => void;
  onNegotiate?: (quote: DisplayQuote) => void;
  isAccepting?: boolean;
}

const BADGE_CONFIG: Record<TrustBadge, { label: string; icon: string; bg: string; text: string }> = {
  master_artisan: { label: 'Master Artisan', icon: '👑', bg: '#FEF3C7', text: '#92400E' },
  top_rated: { label: 'Top Rated', icon: '⭐', bg: '#DCFCE7', text: '#166534' },
  trusted_seller: { label: 'Trusted Seller', icon: '🛡️', bg: '#E0E7FF', text: '#3730A3' },
  emerging_artisan: { label: 'Emerging Artisan', icon: '🌱', bg: '#F3E8FF', text: '#6B21A8' },
};

export const QuoteComparison: React.FC<QuoteComparisonProps> = ({
  quotes,
  rfqTitle,
  onAccept,
  onDecline,
  onNegotiate,
  isAccepting = false,
}) => {
  const handleAcceptPress = (quote: DisplayQuote) => {
    speechService.triggerHaptic('success');
    speechService.speak(`Accepting quote from ${quote.artisanName} for ₹${quote.totalPrice}`);
    onAccept(quote.id);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Artisan Quotes Comparison</Text>
      <Text style={styles.subheading}>{rfqTitle}</Text>

      {quotes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>⏳</Text>
          <Text style={styles.emptyTitle}>Waiting for Artisan Quotes</Text>
          <Text style={styles.emptySubtitle}>
            Matched artisans have been notified and are preparing quotes.
          </Text>
        </View>
      ) : (
        quotes.map((quote, index) => {
          const badge = quote.trustBadge ? BADGE_CONFIG[quote.trustBadge] : null;

          return (
            <View
              key={quote.id}
              testID={`quote-card-${quote.id}`}
              style={[styles.quoteCard, index === 0 && styles.bestQuoteCard]}
            >
              {index === 0 && (
                <View style={styles.bestMatchBanner}>
                  <Text style={styles.bestMatchText}>⭐ TOP MATCH</Text>
                </View>
              )}

              {/* Artisan Header */}
              <View style={styles.headerRow}>
                <View style={styles.artisanInfo}>
                  <Text style={styles.artisanName}>{quote.artisanName}</Text>
                  <Text style={styles.location}>
                    📍 {quote.district}, {quote.state}
                  </Text>
                </View>

                {badge && (
                  <View
                    testID={`trust-badge-${quote.trustBadge}`}
                    style={[styles.badgePill, { backgroundColor: badge.bg }]}
                  >
                    <Text style={styles.badgeIcon}>{badge.icon}</Text>
                    <Text style={[styles.badgeText, { color: badge.text }]}>
                      {badge.label}
                    </Text>
                  </View>
                )}
              </View>

              {/* Price & Lead Time Metrics */}
              <View style={styles.metricsGrid}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Unit Price</Text>
                  <Text style={styles.metricValue}>₹{quote.unitPrice}</Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Total ({quote.qty} pcs)</Text>
                  <Text style={[styles.metricValue, styles.totalHighlight]}>
                    ₹{quote.totalPrice}
                  </Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Lead Time</Text>
                  <Text style={styles.metricValue}>{quote.leadTimeDays} days</Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Rating</Text>
                  <Text style={styles.metricValue}>
                    {quote.rating ? `★ ${quote.rating.toFixed(1)}` : 'New'}
                  </Text>
                </View>
              </View>

              {quote.note && (
                <View style={styles.noteBox}>
                  <Text style={styles.noteText}>"{quote.note}"</Text>
                </View>
              )}

              {/* Action Buttons */}
              <View style={styles.actionsRow}>
                {onNegotiate && (
                  <TouchableOpacity
                    testID={`quote-negotiate-btn-${quote.id}`}
                    style={styles.negotiateBtn}
                    onPress={() => onNegotiate(quote)}
                  >
                    <Text style={styles.negotiateBtnText}>💬 Chat</Text>
                  </TouchableOpacity>
                )}

                {onDecline && (
                  <TouchableOpacity
                    testID={`quote-decline-btn-${quote.id}`}
                    style={styles.declineBtn}
                    onPress={() => onDecline(quote.id)}
                  >
                    <Text style={styles.declineBtnText}>Decline</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  testID={`quote-accept-btn-${quote.id}`}
                  style={[styles.acceptBtn, isAccepting && styles.acceptBtnDisabled]}
                  onPress={() => handleAcceptPress(quote)}
                  disabled={isAccepting}
                >
                  <Text style={styles.acceptBtnText}>
                    {isAccepting ? 'Confirming...' : 'Accept & Order'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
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
  },
  heading: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  subheading: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  emptyContainer: {
    padding: SPACING.xl,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginTop: SPACING.lg,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  emptySubtitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
  quoteCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    overflow: 'hidden',
  },
  bestQuoteCard: {
    borderColor: COLORS.aiTeal,
  },
  bestMatchBanner: {
    backgroundColor: COLORS.aiTealSurface,
    paddingVertical: 3,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
    marginBottom: SPACING.xs,
  },
  bestMatchText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.aiTealDark,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  artisanInfo: {
    flex: 1,
  },
  artisanName: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  location: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADIUS.full,
    gap: 3,
  },
  badgeIcon: {
    fontSize: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  metricItem: {
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  totalHighlight: {
    color: COLORS.primaryDark,
  },
  noteBox: {
    backgroundColor: COLORS.surfaceRaised,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm,
  },
  noteText: {
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'flex-end',
    marginTop: SPACING.xs,
  },
  negotiateBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.aiTeal,
    alignItems: 'center',
  },
  negotiateBtnText: {
    fontSize: 13,
    color: COLORS.aiTealDark,
    fontWeight: '600',
  },
  declineBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
  },
  declineBtnText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  acceptBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  acceptBtnDisabled: {
    opacity: 0.6,
  },
  acceptBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
});
