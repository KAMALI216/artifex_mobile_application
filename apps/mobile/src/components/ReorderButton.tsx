import React, { useState } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

interface ReorderButtonProps {
  orderId: string;
  orderTitle?: string;
  onReorder: (orderId: string) => Promise<void> | void;
  disabled?: boolean;
}

export const ReorderButton: React.FC<ReorderButtonProps> = ({
  orderId,
  orderTitle = 'Order',
  onReorder,
  disabled = false,
}) => {
  const [loading, setLoading] = useState(false);

  const handlePress = async () => {
    speechService.triggerHaptic('medium');
    speechService.speak(`Reordering ${orderTitle}`);
    setLoading(true);
    try {
      await onReorder(orderId);
    } finally {
      setLoading(false);
    }
  };

  return (
    <TouchableOpacity
      testID={`reorder-btn-${orderId}`}
      style={[styles.button, (disabled || loading) && styles.buttonDisabled]}
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={`Reorder ${orderTitle}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={COLORS.textInverse} />
      ) : (
        <>
          <Text style={styles.icon}>🔄</Text>
          <Text style={styles.text}>Buy Again / Reorder</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    gap: SPACING.xs,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  icon: {
    fontSize: 16,
  },
  text: {
    ...TYPOGRAPHY.button,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
