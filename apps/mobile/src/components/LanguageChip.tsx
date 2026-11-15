import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { speechService } from '../services/speech';

export interface LanguageChipProps {
  code?: string;
  name?: string;
  nativeName?: string;
  englishName: string;
  spokenPrompt?: string;
  selected?: boolean;
  isSelected?: boolean;
  onSelect?: (code: string) => void;
  onPress?: () => void;
}

export const LanguageChip: React.FC<LanguageChipProps> = ({
  code = '',
  name,
  nativeName,
  englishName,
  spokenPrompt = '',
  selected,
  isSelected,
  onSelect,
  onPress,
}) => {
  const actualNativeName = name || nativeName || '';
  const actualSelected = isSelected ?? selected ?? false;

  const handlePress = () => {
    speechService.triggerHaptic('light');
    if (spokenPrompt) {
      speechService.speak(spokenPrompt, code);
    }
    if (onPress) onPress();
    if (onSelect) onSelect(code);
  };

  const handleSpeakerPress = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.();
    speechService.triggerHaptic('light');
    speechService.speak(spokenPrompt, code);
  };

  return (
    <View
      style={[
        styles.chip,
        actualSelected ? styles.chipSelected : styles.chipDefault,
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ selected: actualSelected }}
        accessibilityLabel={`${actualNativeName} (${englishName})`}
        activeOpacity={0.8}
        onPress={handlePress}
        style={styles.textColumn}
      >
        <Text style={[styles.nativeText, actualSelected && styles.nativeTextSelected]}>
          {actualNativeName}
        </Text>
        <Text style={[styles.englishText, actualSelected && styles.englishTextSelected]}>
          {englishName}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Listen in ${englishName}`}
        onPress={handleSpeakerPress}
        style={styles.speakerIcon}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.iconSymbol}>🔊</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    width: '48%',
    minWidth: 145,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: SPACING.md,
    paddingRight: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    marginVertical: SPACING.xs,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  chipDefault: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.creamBorder,
  },
  chipSelected: {
    backgroundColor: COLORS.terracottaLight,
    borderColor: COLORS.terracotta,
  },
  textColumn: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: SPACING.xs,
  },
  nativeText: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  nativeTextSelected: {
    color: COLORS.terracottaDark,
  },
  englishText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  englishTextSelected: {
    color: COLORS.terracottaDark,
    fontWeight: '600',
  },
  speakerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.creamSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.sm,
  },
  iconSymbol: {
    fontSize: 18,
  },
});
