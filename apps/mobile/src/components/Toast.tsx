import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';

export interface ToastProps {
  visible?: boolean;
  type?: 'success' | 'error' | 'info';
  message: string;
  onDismiss?: () => void;
}

export const Toast: React.FC<ToastProps> = ({
  visible = true,
  type = 'success',
  message,
  onDismiss,
}) => {
  if (!visible) return null;

  const isSuccess = type === 'success';
  const isError = type === 'error';

  return (
    <View
      style={[
        styles.container,
        isSuccess && styles.success,
        isError && styles.error,
      ]}
      accessibilityRole="alert"
    >
      <Text style={styles.icon}>{isSuccess ? '✓' : isError ? '✕' : 'ℹ'}</Text>
      <Text style={[TYPOGRAPHY.bodyMedium, styles.text]}>{message}</Text>
      {onDismiss && (
        <Text
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          style={styles.closeBtn}
        >
          ✕
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    minHeight: SPACING.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.deepGreen,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    zIndex: 9999,
  },
  success: {
    backgroundColor: COLORS.actionGreen,
  },
  error: {
    backgroundColor: COLORS.actionRed,
  },
  icon: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: 'bold',
    marginRight: SPACING.sm,
  },
  text: {
    color: '#FFF',
    fontWeight: '600',
    flex: 1,
  },
  closeBtn: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    paddingLeft: SPACING.sm,
  },
});
