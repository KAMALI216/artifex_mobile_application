import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface VoiceButtonProps {
  isRecording: boolean;
  onPress: () => void;
  label?: string;
  subLabel?: string;
}

export const VoiceButton: React.FC<VoiceButtonProps> = ({
  isRecording,
  onPress,
  label,
  subLabel,
}) => {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    if (isRecording) {
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1.0,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
    } else {
      pulseAnim.setValue(1);
    }

    return () => {
      if (animation) animation.stop();
    };
  }, [isRecording, pulseAnim]);

  const handlePress = () => {
    speechService.triggerHaptic(isRecording ? 'error' : 'success');
    onPress();
  };

  return (
    <View style={styles.container}>
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={isRecording ? 'Stop recording voice story' : 'Start speaking voice story'}
          activeOpacity={0.8}
          onPress={handlePress}
          style={[
            styles.circle,
            isRecording ? styles.recordingCircle : styles.idleCircle,
          ]}
        >
          <Text style={styles.icon}>{isRecording ? '⏹' : '🎙️'}</Text>
        </TouchableOpacity>
      </Animated.View>

      {label && (
        <Text style={[TYPOGRAPHY.titleMedium, styles.label]}>
          {isRecording ? 'Recording... Tap to Stop' : label}
        </Text>
      )}

      {subLabel && (
        <Text style={[TYPOGRAPHY.caption, styles.subLabel]}>
          {subLabel}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
  },
  circle: {
    width: SPACING.giantVoiceButton,
    height: SPACING.giantVoiceButton,
    borderRadius: SPACING.giantVoiceButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  idleCircle: {
    backgroundColor: COLORS.terracotta,
  },
  recordingCircle: {
    backgroundColor: COLORS.actionRed,
  },
  icon: {
    fontSize: 36,
    color: COLORS.textOnPrimary,
  },
  label: {
    marginTop: SPACING.sm,
    textAlign: 'center',
    color: COLORS.textPrimary,
  },
  subLabel: {
    marginTop: 2,
    textAlign: 'center',
    color: COLORS.textSecondary,
  },
});
