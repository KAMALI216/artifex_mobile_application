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

export interface ArtisanOrderItem {
  id: string;
  orderNumber: string;
  buyerName: string;
  productTitle: string;
  quantity: number;
  totalAmount: number;
  status: 'enquiry' | 'negotiation' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled';
  carrier?: string;
  trackingNumber?: string;
  isPaidOffline?: boolean;
  dueDate?: string;
}

interface ArtisanOrdersViewProps {
  orders: ArtisanOrderItem[];
  onTransitionStatus: (orderId: string, toStatus: string, proofUrl?: string) => Promise<void> | void;
  onConfirmOfflinePayment?: (orderId: string) => Promise<void> | void;
  onUploadProof?: (orderId: string) => Promise<string | undefined> | string | undefined;
}

const NEXT_STATUS_MAP: Record<string, { next: string; label: string; icon: string }> = {
  confirmed: { next: 'in_production', label: 'Start Production', icon: '🔨' },
  in_production: { next: 'ready_to_ship', label: 'Mark Ready to Ship', icon: '📦' },
  ready_to_ship: { next: 'shipped', label: 'Mark Shipped', icon: '🚚' },
  shipped: { next: 'delivered', label: 'Confirm Delivered', icon: '✅' },
};

export const ArtisanOrdersView: React.FC<ArtisanOrdersViewProps> = ({
  orders,
  onTransitionStatus,
  onConfirmOfflinePayment,
  onUploadProof,
}) => {
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  const filteredOrders = orders.filter((o) => {
    if (activeFilter === 'all') return true;
    return o.status === activeFilter;
  });

  const handleAdvanceStatus = async (order: ArtisanOrderItem) => {
    const nextConfig = NEXT_STATUS_MAP[order.status];
    if (!nextConfig) return;

    speechService.triggerHaptic('medium');
    speechService.speak(`Advancing status to ${nextConfig.label}`);
    setTransitioningId(order.id);

    try {
      let proofUrl: string | undefined;
      if (order.status === 'in_production' && onUploadProof) {
        proofUrl = await onUploadProof(order.id);
      }
      await onTransitionStatus(order.id, nextConfig.next, proofUrl);
    } finally {
      setTransitioningId(null);
    }
  };

  const handleConfirmPayment = async (orderId: string) => {
    speechService.triggerHaptic('success');
    speechService.speak('Confirming offline invoice payment received');
    await onConfirmOfflinePayment?.(orderId);
  };

  return (
    <View style={styles.container}>
      {/* Status Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterContent}
      >
        {['all', 'confirmed', 'in_production', 'ready_to_ship', 'shipped', 'delivered'].map((filter) => {
          const isSelected = activeFilter === filter;
          return (
            <TouchableOpacity
              key={filter}
              testID={`filter-chip-${filter}`}
              style={[styles.filterChip, isSelected && styles.filterChipSelected]}
              onPress={() => setActiveFilter(filter)}
            >
              <Text style={[styles.filterChipText, isSelected && styles.filterChipTextSelected]}>
                {filter === 'all' ? 'All Orders' : filter.replace('_', ' ').toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Orders List */}
      <ScrollView style={styles.ordersList} contentContainerStyle={styles.ordersContent}>
        {filteredOrders.length === 0 ? (
          <View style={styles.emptyView}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyTitle}>No Orders in this Stage</Text>
          </View>
        ) : (
          filteredOrders.map((order) => {
            const nextAction = NEXT_STATUS_MAP[order.status];
            const isProcessing = transitioningId === order.id;

            return (
              <View
                key={order.id}
                testID={`artisan-order-card-${order.id}`}
                style={styles.orderCard}
              >
                {/* Header */}
                <View style={styles.cardHeader}>
                  <View>
                    <Text style={styles.orderNum}>Order #{order.orderNumber}</Text>
                    <Text style={styles.buyerText}>Buyer: {order.buyerName}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) }]}>
                    <Text style={styles.statusBadgeText}>
                      {order.status.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                </View>

                {/* Details */}
                <Text style={styles.productTitle}>{order.productTitle}</Text>
                <View style={styles.metricsRow}>
                  <Text style={styles.metricText}>Qty: {order.quantity} units</Text>
                  <Text style={styles.metricText}>Total: ₹{order.totalAmount}</Text>
                  {order.dueDate && (
                    <Text style={styles.metricText}>Due: {order.dueDate}</Text>
                  )}
                </View>

                {/* Offline Payment Status & Toggle */}
                {onConfirmOfflinePayment && !order.isPaidOffline && (
                  <View style={styles.paymentNotice}>
                    <Text style={styles.paymentNoticeText}>
                      💰 Offline Invoice Payment Pending
                    </Text>
                    <TouchableOpacity
                      testID={`confirm-payment-btn-${order.id}`}
                      style={styles.confirmPaymentBtn}
                      onPress={() => handleConfirmPayment(order.id)}
                    >
                      <Text style={styles.confirmPaymentBtnText}>Mark Paid (UPI/Bank)</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Status Transition Action */}
                {nextAction && (
                  <View style={styles.actionContainer}>
                    <TouchableOpacity
                      testID={`advance-status-btn-${order.id}`}
                      style={[styles.advanceBtn, isProcessing && styles.advanceBtnDisabled]}
                      onPress={() => handleAdvanceStatus(order)}
                      disabled={isProcessing}
                    >
                      <Text style={styles.advanceBtnIcon}>{nextAction.icon}</Text>
                      <Text style={styles.advanceBtnText}>
                        {isProcessing ? 'Updating...' : nextAction.label}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

function getStatusColor(status: string): string {
  switch (status) {
    case 'confirmed':
      return COLORS.aiTeal;
    case 'in_production':
      return COLORS.primary;
    case 'ready_to_ship':
      return COLORS.turmericYellow;
    case 'shipped':
      return COLORS.naturalIndigo;
    case 'delivered':
      return COLORS.actionGreen;
    default:
      return COLORS.textMuted;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  filterScroll: {
    maxHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
    backgroundColor: COLORS.surface,
  },
  filterContent: {
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  filterChipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primaryDark,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextSelected: {
    color: COLORS.textInverse,
  },
  ordersList: {
    flex: 1,
  },
  ordersContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  emptyView: {
    padding: SPACING.xl,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: SPACING.xs,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textSecondary,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  orderNum: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  buyerText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  statusBadge: {
    paddingVertical: 3,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  statusBadgeText: {
    color: COLORS.textInverse,
    fontSize: 10,
    fontWeight: '700',
  },
  productTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 4,
    marginBottom: SPACING.xs,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm,
  },
  metricText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  paymentNotice: {
    backgroundColor: COLORS.actionAmberLight,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  paymentNoticeText: {
    fontSize: 11,
    color: COLORS.actionAmber,
    fontWeight: '600',
  },
  confirmPaymentBtn: {
    backgroundColor: COLORS.actionAmber,
    paddingVertical: 4,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  confirmPaymentBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  actionContainer: {
    marginTop: SPACING.xs,
  },
  advanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    gap: SPACING.xs,
  },
  advanceBtnDisabled: {
    opacity: 0.6,
  },
  advanceBtnIcon: {
    fontSize: 16,
  },
  advanceBtnText: {
    ...TYPOGRAPHY.button,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
