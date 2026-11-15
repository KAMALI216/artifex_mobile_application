import React from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  audioPrompt?: string;
  language?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmSheet: React.FC<ConfirmSheetProps> = ({
  visible,
  title,
  description,
  confirmLabel = 'Approve (✓)',
  cancelLabel = 'Cancel (✕)',
  audioPrompt,
  language = 'hi',
  onConfirm,
  onCancel,
}) => {
  if (!visible) return null;

  const handleSpeak = () => {
    speechService.triggerHaptic('light');
    speechService.speak(audioPrompt || `${title}. ${description || ''}`, language);
  };

  const handleConfirm = () => {
    speechService.triggerHaptic('success');
    onConfirm();
  };

  const handleCancel = () => {
    speechService.triggerHaptic('warning');
    onCancel();
  };

  return (
    <Modal
      transparent
      animationType="slide"
      visible={visible}
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={[TYPOGRAPHY.titleMedium, styles.title]}>{title}</Text>
            <TouchableOpacity
              onPress={handleSpeak}
              style={styles.speakerBtn}
              accessibilityLabel="Listen"
            >
              <Text style={{ fontSize: 20 }}>🔊</Text>
            </TouchableOpacity>
          </View>

          {description && (
            <Text style={[TYPOGRAPHY.bodyMedium, styles.description]}>
              {description}
            </Text>
          )}

          <View style={styles.buttonRow}>
            {/* Cancel (Red Cross) */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
              onPress={handleCancel}
              style={[styles.actionBtn, styles.cancelBtn]}
            >
              <Text style={styles.cancelIcon}>✕</Text>
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>

            {/* Confirm (Green Tick) */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              onPress={handleConfirm}
              style={[styles.actionBtn, styles.confirmBtn]}
            >
              <Text style={styles.confirmIcon}>✓</Text>
              <Text style={styles.confirmText}>{confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  title: {
    color: COLORS.textPrimary,
    flex: 1,
  },
  speakerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  description: {
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  actionBtn: {
    flex: 1,
    minHeight: SPACING.largeTouchTarget,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    elevation: 2,
  },
  cancelBtn: {
    backgroundColor: COLORS.actionRedLight,
    borderWidth: 2,
    borderColor: COLORS.actionRed,
  },
  cancelIcon: {
    fontSize: 22,
    color: COLORS.actionRed,
    fontWeight: 'bold',
    marginRight: SPACING.xs,
  },
  cancelText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.actionRed,
  },
  confirmBtn: {
    backgroundColor: COLORS.actionGreen,
  },
  confirmIcon: {
    fontSize: 22,
    color: '#FFF',
    fontWeight: 'bold',
    marginRight: SPACING.xs,
  },
  confirmText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
});
