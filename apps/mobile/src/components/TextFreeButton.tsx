import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
  GestureResponderEvent,
} from 'react-native';
import * as Speech from 'expo-speech';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';

export interface TextFreeButtonProps {
  label: string;
  icon?: string;
  colorCue?: 'green' | 'amber' | 'red' | 'primary';
  size?: 'normal' | 'large' | 'giant';
  audioPrompt?: string;
  language?: string;
  disabled?: boolean;
  onPress: (event: GestureResponderEvent) => void;
  style?: ViewStyle;
}

export const TextFreeButton: React.FC<TextFreeButtonProps> = ({
  label,
  icon,
  colorCue = 'primary',
  size = 'large',
  audioPrompt,
  language = 'hi',
  disabled = false,
  onPress,
  style,
}) => {
  const handlePress = (e: GestureResponderEvent) => {
    if (disabled) return;
    if (audioPrompt) {
      Speech.speak(audioPrompt, { language, pitch: 1.0, rate: 0.9 });
    }
    onPress(e);
  };

  const getBackgroundColor = (): string => {
    if (disabled) return COLORS.surfaceHighlight;
    switch (colorCue) {
      case 'green':
        return COLORS.actionGreen;
      case 'amber':
        return COLORS.actionAmber;
      case 'red':
        return COLORS.actionRed;
      case 'primary':
      default:
        return COLORS.primary;
    }
  };

  const getHeight = (): number => {
    switch (size) {
      case 'giant':
        return SPACING.giantVoiceButton;
      case 'large':
        return SPACING.largeTouchTarget;
      case 'normal':
      default:
        return SPACING.minTouchTarget;
    }
  };

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      activeOpacity={0.8}
      disabled={disabled}
      onPress={handlePress}
      style={[
        styles.button,
        {
          backgroundColor: getBackgroundColor(),
          minHeight: getHeight(),
        },
        style,
      ]}
    >
      {Boolean(icon) && <Text style={styles.icon}>{icon}</Text>}
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    minWidth: SPACING.minTouchTarget,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  icon: {
    fontSize: 24,
    marginRight: SPACING.sm,
    color: COLORS.textPrimary,
  },
  label: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
});
