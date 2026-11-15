import React from 'react';
import {
  ActivityIndicator,
  GestureResponderEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface ButtonProps {
  label?: string;
  title?: string;
  onPress: (event: GestureResponderEvent) => void;
  variant?: 'primary' | 'secondary' | 'deepGreen' | 'teal' | 'outline' | 'danger' | 'green' | 'terracotta';
  size?: 'normal' | 'large' | 'medium';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  disabled?: boolean;
  audioPrompt?: string;
  language?: string;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  label,
  title,
  onPress,
  variant = 'primary',
  size = 'normal',
  icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  audioPrompt,
  language = 'hi',
  style,
  textStyle,
  accessibilityLabel,
}) => {
  const displayLabel = title || label || '';

  const handlePress = (e: GestureResponderEvent) => {
    if (disabled || loading) return;
    speechService.triggerHaptic('light');

    if (audioPrompt) {
      speechService.speak(audioPrompt, language);
    }
    onPress(e);
  };

  const getBackgroundColor = (): string => {
    if (disabled) return '#D6D3D1';
    switch (variant) {
      case 'primary':
      case 'terracotta':
        return COLORS.terracotta;
      case 'deepGreen':
      case 'green':
        return COLORS.deepGreen;
      case 'teal':
        return COLORS.aiTeal;
      case 'secondary':
        return COLORS.creamMuted;
      case 'danger':
        return COLORS.actionRed;
      case 'outline':
        return 'transparent';
    }
  };

  const getTextColor = (): string => {
    if (disabled) return '#78716C';
    switch (variant) {
      case 'primary':
      case 'terracotta':
      case 'deepGreen':
      case 'green':
      case 'teal':
      case 'danger':
        return COLORS.textOnPrimary;
      case 'secondary':
        return COLORS.textPrimary;
      case 'outline':
        return COLORS.terracotta;
    }
  };

  const minHeight = size === 'large' ? SPACING.largeTouchTarget : SPACING.minTouchTarget;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || displayLabel}
      activeOpacity={0.8}
      disabled={disabled || loading}
      onPress={handlePress}
      style={[
        styles.button,
        {
          backgroundColor: getBackgroundColor(),
          minHeight,
          borderWidth: variant === 'outline' ? 2 : 0,
          borderColor: variant === 'outline' ? COLORS.terracotta : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} size="small" />
      ) : (
        <>
          {icon && iconPosition === 'left' && <>{icon}</>}
          <Text
            style={[
              TYPOGRAPHY.buttonLabel,
              { color: getTextColor(), marginHorizontal: icon ? SPACING.sm : 0 },
              textStyle,
            ]}
          >
            {displayLabel}
          </Text>
          {icon && iconPosition === 'right' && <>{icon}</>}
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    minWidth: SPACING.minTouchTarget,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2.5,
  },
});
