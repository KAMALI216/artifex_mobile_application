import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface IncomingRfqItem {
  id: string;
  buyerName: string;
  category: string;
  title: string;
  quantity: number;
  specifications?: string;
  buyerTargetPrice?: number;
  neededByDays: number;
  calculatedBaseCost: number; // Cost-floor: never allow quote or counter below this
  suggestedPrice: number;
  bulkTiers?: Array<{ minQty: number; discountPct: number; unitPrice: number }>;
}

interface IncomingRfqCardProps {
  rfq: IncomingRfqItem;
  onAccept: (rfqId: string, unitPrice: number, leadTimeDays: number) => void;
  onCounter: (rfqId: string, counterPrice: number, note: string) => void;
  onDecline: (rfqId: string) => void;
  isSubmitting?: boolean;
}

export const IncomingRfqCard: React.FC<IncomingRfqCardProps> = ({
  rfq,
  onAccept,
  onCounter,
  onDecline,
  isSubmitting = false,
}) => {
  const [quotePrice, setQuotePrice] = useState<string>(String(rfq.suggestedPrice));
  const [leadTime, setLeadTime] = useState<string>(String(rfq.neededByDays));
  const [showCounterSheet, setShowCounterSheet] = useState(false);
  const [counterNote, setCounterNote] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const priceNum = parseFloat(quotePrice) || 0;
  const isBelowFloor = priceNum < rfq.calculatedBaseCost;

  const handleAccept = () => {
    if (isBelowFloor) {
      setErrorMessage(`Cannot quote below base cost ₹${rfq.calculatedBaseCost}`);
      speechService.triggerHaptic('warning');
      return;
    }
    setErrorMessage(null);
    speechService.triggerHaptic('success');
    onAccept(rfq.id, priceNum, parseInt(leadTime, 10) || rfq.neededByDays);
  };

  const handleApplyCounterSuggestion = (price: number) => {
    speechService.triggerHaptic('light');
    setQuotePrice(String(price));
    setErrorMessage(null);
  };

  const handleSendCounter = () => {
    if (isBelowFloor) {
      setErrorMessage(`Counter-offer cannot be below base cost ₹${rfq.calculatedBaseCost}`);
      speechService.triggerHaptic('warning');
      return;
    }
    setErrorMessage(null);
    speechService.triggerHaptic('medium');
    onCounter(rfq.id, priceNum, counterNote);
    setShowCounterSheet(false);
  };

  return (
    <View style={styles.card} testID={`incoming-rfq-card-${rfq.id}`}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.badge}>MATCHED RFQ</Text>
          <Text style={styles.title}>{rfq.title}</Text>
          <Text style={styles.buyer}>Buyer: {rfq.buyerName}</Text>
        </View>
        <View style={styles.qtyBox}>
          <Text style={styles.qtyValue}>{rfq.quantity}</Text>
          <Text style={styles.qtyUnit}>units</Text>
        </View>
      </View>

      {/* Specifications */}
      {rfq.specifications && (
        <Text style={styles.specs}>"{rfq.specifications}"</Text>
      )}

      {/* Pricing Engine Pre-fill & Cost Floor Guard */}
      <View style={styles.costBox}>
        <View style={styles.costRow}>
          <Text style={styles.costLabel}>Base Cost Floor (Min Safe Price):</Text>
          <Text style={styles.costValue}>₹{rfq.calculatedBaseCost}/unit</Text>
        </View>
        <View style={styles.costRow}>
          <Text style={styles.costLabel}>Suggested Market Price:</Text>
          <Text style={[styles.costValue, styles.highlightTeal]}>
            ₹{rfq.suggestedPrice}/unit
          </Text>
        </View>
        {rfq.buyerTargetPrice && (
          <View style={styles.costRow}>
            <Text style={styles.costLabel}>Buyer Target Price:</Text>
            <Text style={styles.costValue}>₹{rfq.buyerTargetPrice}/unit</Text>
          </View>
        )}
      </View>

      {/* Bulk Tier Quick-Select Chips */}
      {rfq.bulkTiers && rfq.bulkTiers.length > 0 && (
        <View style={styles.tiersContainer}>
          <Text style={styles.tiersHeading}>Bulk Tier Discounts:</Text>
          <View style={styles.tiersRow}>
            {rfq.bulkTiers.map((tier, idx) => (
              <TouchableOpacity
                key={idx}
                testID={`bulk-tier-chip-${tier.minQty}`}
                style={styles.tierChip}
                onPress={() => handleApplyCounterSuggestion(tier.unitPrice)}
              >
                <Text style={styles.tierText}>
                  {tier.minQty}+ pcs: ₹{tier.unitPrice} ({tier.discountPct}% off)
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Price & Lead Time Inputs */}
      <View style={styles.inputsRow}>
        <View style={styles.inputCol}>
          <Text style={styles.inputLabel}>Your Quote Price (₹/unit)</Text>
          <TextInput
            testID={`quote-price-input-${rfq.id}`}
            style={[styles.input, isBelowFloor && styles.inputError]}
            value={quotePrice}
            onChangeText={setQuotePrice}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.inputCol}>
          <Text style={styles.inputLabel}>Lead Time (Days)</Text>
          <TextInput
            testID={`quote-leadtime-input-${rfq.id}`}
            style={styles.input}
            value={leadTime}
            onChangeText={setLeadTime}
            keyboardType="numeric"
          />
        </View>
      </View>

      {/* Error Warning */}
      {errorMessage && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
        </View>
      )}

      {/* Counter Negotiation Drawer */}
      {showCounterSheet && (
        <View style={styles.counterDrawer} testID={`counter-drawer-${rfq.id}`}>
          <Text style={styles.counterHeading}>Send Counter-Offer</Text>
          <TextInput
            testID={`counter-note-input-${rfq.id}`}
            style={styles.counterNoteInput}
            value={counterNote}
            onChangeText={setCounterNote}
            placeholder="Add explanation: material quality, customization, rush fee..."
            placeholderTextColor={COLORS.textMuted}
          />
          <TouchableOpacity
            testID={`send-counter-btn-${rfq.id}`}
            style={styles.submitCounterBtn}
            onPress={handleSendCounter}
          >
            <Text style={styles.submitCounterText}>Submit Counter-Offer</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Action Buttons: Accept / Counter / Decline */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          testID={`decline-rfq-btn-${rfq.id}`}
          style={styles.declineBtn}
          onPress={() => onDecline(rfq.id)}
        >
          <Text style={styles.declineText}>Decline</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID={`open-counter-btn-${rfq.id}`}
          style={styles.counterToggleBtn}
          onPress={() => setShowCounterSheet((p) => !p)}
        >
          <Text style={styles.counterToggleText}>
            {showCounterSheet ? 'Close Counter' : 'Counter-Offer'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID={`accept-rfq-btn-${rfq.id}`}
          style={[styles.acceptBtn, isSubmitting && styles.acceptBtnDisabled]}
          onPress={handleAccept}
          disabled={isSubmitting}
        >
          <Text style={styles.acceptText}>
            {isSubmitting ? 'Quoting...' : 'Quote & Accept'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  headerLeft: {
    flex: 1,
  },
  badge: {
    backgroundColor: COLORS.aiTealSurface,
    color: COLORS.aiTealDark,
    fontSize: 10,
    fontWeight: '700',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  buyer: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  qtyBox: {
    backgroundColor: COLORS.creamSurface,
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  qtyValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  qtyUnit: {
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  specs: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    marginBottom: SPACING.sm,
  },
  costBox: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm,
    gap: 3,
  },
  costRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  costLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  costValue: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  highlightTeal: {
    color: COLORS.aiTealDark,
    fontWeight: '700',
  },
  tiersContainer: {
    marginBottom: SPACING.sm,
  },
  tiersHeading: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 3,
  },
  tiersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  tierChip: {
    backgroundColor: COLORS.greenSurface,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
  },
  tierText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.actionGreen,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  inputCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  input: {
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  inputError: {
    borderColor: COLORS.actionRed,
    backgroundColor: COLORS.actionRedLight,
  },
  errorBox: {
    backgroundColor: COLORS.actionRedLight,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.sm,
  },
  errorText: {
    color: COLORS.actionRed,
    fontSize: 11,
    fontWeight: '600',
  },
  counterDrawer: {
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.sm,
  },
  counterHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  counterNoteInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
    fontSize: 12,
    minHeight: 50,
    textAlignVertical: 'top',
    marginBottom: SPACING.xs,
  },
  submitCounterBtn: {
    backgroundColor: COLORS.aiTeal,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  submitCounterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'flex-end',
    marginTop: SPACING.xs,
  },
  declineBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
  },
  declineText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  counterToggleBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.aiTeal,
    alignItems: 'center',
  },
  counterToggleText: {
    fontSize: 12,
    color: COLORS.aiTealDark,
    fontWeight: '600',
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
  acceptText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
});
