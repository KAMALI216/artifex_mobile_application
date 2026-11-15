import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface OrderTrackingDetails {
  orderId: string;
  status: 'enquiry' | 'negotiation' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered' | 'cancelled';
  carrier?: string;
  trackingNumber?: string;
  expectedDelivery?: string;
  artisanName?: string;
  buyerName?: string;
  totalAmount: number;
  itemCount: number;
  hasOfflineInvoice?: boolean;
}

interface OrderTrackingTimelineProps {
  order: OrderTrackingDetails;
  onViewInvoice?: (orderId: string) => void;
  onTrackCarrier?: (trackingNumber: string, carrier: string) => void;
  onContactSupport?: () => void;
}

const LIFECYCLE_STEPS = [
  { key: 'confirmed', label: 'Order Confirmed', icon: '📝', desc: 'Advance verified & inventory locked' },
  { key: 'in_production', label: 'In Production', icon: '🔨', desc: 'Crafting in artisan workshop' },
  { key: 'ready_to_ship', label: 'Ready to Ship', icon: '📦', desc: 'Quality checked & packed' },
  { key: 'shipped', label: 'Shipped', icon: '🚚', desc: 'In transit with logistics carrier' },
  { key: 'delivered', label: 'Delivered', icon: '✅', desc: 'Safely delivered to destination' },
];

export const OrderTrackingTimeline: React.FC<OrderTrackingTimelineProps> = ({
  order,
  onViewInvoice,
  onTrackCarrier,
  onContactSupport,
}) => {
  const currentStepIndex = LIFECYCLE_STEPS.findIndex((s) => s.key === order.status);
  const activeIdx = currentStepIndex >= 0 ? currentStepIndex : 0;
  const isCancelled = order.status === 'cancelled';

  const handleSpeakStatus = () => {
    speechService.triggerHaptic('light');
    const step = LIFECYCLE_STEPS[activeIdx];
    speechService.speak(
      `Order status is ${step?.label || order.status}. Total amount ₹${order.totalAmount}`
    );
  };

  return (
    <View style={styles.container} testID={`order-tracking-timeline-${order.orderId}`}>
      {/* Header Info */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.orderNumber}>Order #{order.orderId.substring(0, 8).toUpperCase()}</Text>
          <Text style={styles.orderSubtext}>
            {order.itemCount} items • ₹{order.totalAmount}
          </Text>
        </View>

        <TouchableOpacity
          testID="speak-order-status-btn"
          style={styles.speakButton}
          onPress={handleSpeakStatus}
        >
          <Text style={styles.speakIcon}>🔊</Text>
        </TouchableOpacity>
      </View>

      {/* Cancelled Alert Banner */}
      {isCancelled && (
        <View testID="order-cancelled-banner" style={styles.cancelledBanner}>
          <Text style={styles.cancelledIcon}>⚠️</Text>
          <Text style={styles.cancelledText}>This order has been cancelled.</Text>
        </View>
      )}

      {/* 5-Step Visual Timeline */}
      {!isCancelled && (
        <View style={styles.stepsContainer}>
          {LIFECYCLE_STEPS.map((step, idx) => {
            const isCompleted = idx < activeIdx;
            const isCurrent = idx === activeIdx;
            const isUpcoming = idx > activeIdx;

            return (
              <View key={step.key} style={styles.stepRow} testID={`step-${step.key}`}>
                {/* Node & Connector */}
                <View style={styles.nodeColumn}>
                  <View
                    style={[
                      styles.nodeCircle,
                      isCompleted && styles.nodeCompleted,
                      isCurrent && styles.nodeCurrent,
                      isUpcoming && styles.nodeUpcoming,
                    ]}
                  >
                    <Text style={styles.nodeIcon}>
                      {isCompleted ? '✓' : step.icon}
                    </Text>
                  </View>
                  {idx < LIFECYCLE_STEPS.length - 1 && (
                    <View
                      style={[
                        styles.connectorLine,
                        idx < activeIdx && styles.connectorCompleted,
                      ]}
                    />
                  )}
                </View>

                {/* Step Description */}
                <View style={styles.stepInfo}>
                  <Text
                    style={[
                      styles.stepLabel,
                      isCurrent && styles.stepLabelCurrent,
                      isCompleted && styles.stepLabelCompleted,
                    ]}
                  >
                    {step.label}
                  </Text>
                  <Text style={styles.stepDesc}>{step.desc}</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Carrier Tracking Card (when shipped or delivered) */}
      {(order.status === 'shipped' || order.status === 'delivered') && order.trackingNumber && (
        <View testID="carrier-tracking-card" style={styles.carrierCard}>
          <View style={styles.carrierHeader}>
            <Text style={styles.carrierIcon}>🚚</Text>
            <View style={styles.carrierMeta}>
              <Text style={styles.carrierName}>{order.carrier || 'Logistics Partner'}</Text>
              <Text style={styles.trackingNum}>AWB: {order.trackingNumber}</Text>
            </View>
            {onTrackCarrier && (
              <TouchableOpacity
                testID="track-carrier-link-btn"
                style={styles.trackLinkBtn}
                onPress={() => onTrackCarrier(order.trackingNumber!, order.carrier || 'Manual')}
              >
                <Text style={styles.trackLinkText}>Live Track ↗</Text>
              </TouchableOpacity>
            )}
          </View>
          {order.expectedDelivery && (
            <Text style={styles.expectedDate}>
              Expected by: {new Date(order.expectedDelivery).toLocaleDateString()}
            </Text>
          )}
        </View>
      )}

      {/* Offline Invoice Option */}
      <View style={styles.footerActions}>
        {onViewInvoice && (
          <TouchableOpacity
            testID="view-offline-invoice-btn"
            style={styles.invoiceBtn}
            onPress={() => onViewInvoice(order.orderId)}
          >
            <Text style={styles.invoiceBtnText}>📄 Proforma Invoice (PDF)</Text>
          </TouchableOpacity>
        )}

        {onContactSupport && (
          <TouchableOpacity
            testID="contact-support-btn"
            style={styles.supportBtn}
            onPress={onContactSupport}
          >
            <Text style={styles.supportBtnText}>Need Help?</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
    paddingBottom: SPACING.sm,
  },
  orderNumber: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  orderSubtext: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  speakButton: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  speakIcon: {
    fontSize: 18,
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.actionRedLight,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.md,
    gap: SPACING.xs,
  },
  cancelledIcon: {
    fontSize: 20,
  },
  cancelledText: {
    color: COLORS.actionRed,
    fontWeight: '600',
    fontSize: 13,
  },
  stepsContainer: {
    marginVertical: SPACING.xs,
  },
  stepRow: {
    flexDirection: 'row',
    minHeight: 52,
  },
  nodeColumn: {
    alignItems: 'center',
    width: 36,
    marginRight: SPACING.xs,
  },
  nodeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  nodeCompleted: {
    backgroundColor: COLORS.actionGreen,
  },
  nodeCurrent: {
    backgroundColor: COLORS.primary,
    borderWidth: 3,
    borderColor: COLORS.terracottaLight,
  },
  nodeUpcoming: {
    backgroundColor: COLORS.creamMuted,
  },
  nodeIcon: {
    fontSize: 12,
    color: COLORS.surface,
    fontWeight: '700',
  },
  connectorLine: {
    width: 2,
    flex: 1,
    backgroundColor: COLORS.creamMuted,
    marginVertical: 2,
  },
  connectorCompleted: {
    backgroundColor: COLORS.actionGreen,
  },
  stepInfo: {
    flex: 1,
    paddingBottom: SPACING.sm,
  },
  stepLabel: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  stepLabelCurrent: {
    color: COLORS.primaryDark,
    fontWeight: '700',
    fontSize: 14,
  },
  stepLabelCompleted: {
    color: COLORS.textPrimary,
  },
  stepHindi: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  stepDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  carrierCard: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.aiTeal,
    marginTop: SPACING.sm,
  },
  carrierHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  carrierIcon: {
    fontSize: 22,
  },
  carrierMeta: {
    flex: 1,
  },
  carrierName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  trackingNum: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  trackLinkBtn: {
    backgroundColor: COLORS.aiTeal,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  trackLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  expectedDate: {
    fontSize: 11,
    color: COLORS.aiTealDark,
    fontWeight: '600',
    marginTop: 4,
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.creamBorder,
  },
  invoiceBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceRaised,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  invoiceBtnText: {
    fontSize: 12,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  supportBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
  },
  supportBtnText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
});
