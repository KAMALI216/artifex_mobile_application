import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface IconCardProps {
  title: string;
  subtitle?: string;
  icon: string | React.ReactNode;
  selected?: boolean;
  isSelected?: boolean;
  badge?: string;
  onPress: () => void;
  audioPrompt?: string;
  speechPrompt?: string;
  language?: string;
  languageCode?: string;
  style?: ViewStyle;
}

export const IconCard: React.FC<IconCardProps> = ({
  title,
  subtitle,
  icon,
  selected = false,
  isSelected,
  badge,
  onPress,
  audioPrompt,
  speechPrompt,
  language = 'hi',
  languageCode,
  style,
}) => {
  const actualSelected = isSelected ?? selected;
  const actualPrompt = speechPrompt || audioPrompt;
  const actualLang = languageCode || language;
  const handleSpeak = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.();
    speechService.triggerHaptic('light');
    const textToSpeak = actualPrompt || `${title}. ${subtitle || ''}`;
    speechService.speak(textToSpeak, actualLang);
  };

  const handleCardPress = () => {
    speechService.triggerHaptic('medium');
    onPress();
  };

  return (
    <View
      style={[
        styles.card,
        actualSelected && styles.cardSelected,
        style,
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ selected: actualSelected }}
        accessibilityLabel={`${title}. ${subtitle || ''}`}
        activeOpacity={0.85}
        onPress={handleCardPress}
        style={styles.cardPress}
      >
        <View style={styles.topRow}>
          <View style={[styles.iconContainer, actualSelected && styles.iconContainerSelected]}>
            {typeof icon === 'string' ? (
              <Text style={styles.iconText}>{icon}</Text>
            ) : (
              icon
            )}
          </View>

          {badge && (
            <View style={styles.badgeBox}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          )}

          <View style={styles.speakerSpacer} />
        </View>

        <Text style={[TYPOGRAPHY.titleMedium, styles.title, actualSelected && styles.titleSelected]}>
          {title}
        </Text>

        {subtitle && (
          <Text style={[TYPOGRAPHY.bodyMedium, styles.subtitle]}>
            {subtitle}
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Listen to ${title}`}
        onPress={handleSpeak}
        style={[styles.speakerButton, styles.speakerFloating]}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Text style={styles.speakerIcon}>🔊</Text>
      </TouchableOpacity>

      {actualSelected && (
        <View style={styles.checkBadge}>
          <Text style={styles.checkText}>✓</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    marginVertical: SPACING.xs,
    borderWidth: 2,
    borderColor: COLORS.creamBorder,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    position: 'relative',
  },
  cardPress: {
    padding: SPACING.md,
    minHeight: SPACING.largeTouchTarget,
  },
  speakerFloating: {
    position: 'absolute',
    top: SPACING.md,
    right: SPACING.md,
    zIndex: 2,
  },
  speakerSpacer: {
    width: 44,
    height: 44,
  },
  cardSelected: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.terracottaLight,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSelected: {
    backgroundColor: COLORS.surface,
  },
  iconText: {
    fontSize: 32,
  },
  badgeBox: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  speakerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speakerIcon: {
    fontSize: 20,
  },
  title: {
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  titleSelected: {
    color: COLORS.terracottaDark,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  checkBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    zIndex: 3,
    pointerEvents: 'none',
  },
  checkText: {
    color: COLORS.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
