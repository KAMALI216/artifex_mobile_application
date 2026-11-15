import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, Text, View } from 'react-native';
import { COLORS } from '@/theme/colors';
import { RADIUS, SPACING } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { useTranslation } from 'react-i18next';

interface SpeakScreenButtonProps {
  textToSpeak: string;
  variant?: 'floating' | 'header' | 'banner';
  languageCode?: string;
  label?: string;
}

export const SpeakScreenButton: React.FC<SpeakScreenButtonProps> = ({
  textToSpeak,
  variant = 'header',
  languageCode,
  label,
}) => {
  const { t, i18n } = useTranslation();
  const lang = languageCode || i18n.language || 'en';
  const [isPlaying, setIsPlaying] = useState(false);

  const handleToggleSpeak = async () => {
    speechService.triggerHaptic('medium');
    if (isPlaying) {
      await speechService.stop();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      await speechService.speak(textToSpeak, lang);
      // Automatically reset playing state after a moment or when done
      setTimeout(() => {
        setIsPlaying(false);
      }, 5000);
    }
  };

  if (variant === 'floating') {
    return (
      <TouchableOpacity
        style={[styles.floatingBtn, isPlaying && styles.btnActive]}
        onPress={handleToggleSpeak}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Stop screen audio' : 'Speak this screen'}
        accessibilityHint="Reads the current screen instructions and content out loud"
      >
        <Text style={styles.floatingIcon}>{isPlaying ? '⏹️' : '🔊'}</Text>
        <Text style={styles.floatingLabel}>{label || (isPlaying ? t('common.stop', 'Stop') : t('common.listen', 'Listen'))}</Text>
      </TouchableOpacity>
    );
  }

  if (variant === 'banner') {
    return (
      <TouchableOpacity
        style={[styles.bannerBtn, isPlaying && styles.bannerActive]}
        onPress={handleToggleSpeak}
        accessibilityRole="button"
        accessibilityLabel="Speak screen details"
      >
        <Text style={styles.bannerIcon}>{isPlaying ? '⏹️' : '🔊'}</Text>
        <View style={styles.bannerTextCol}>
          <Text style={styles.bannerTitle}>
            {isPlaying ? t('common.stopAudio', 'Stop Audio') : t('common.speakScreen', 'Listen to this screen')}
          </Text>
          <Text style={styles.bannerSubtitle} numberOfLines={1}>
            {textToSpeak}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  // Default: Header button
  return (
    <TouchableOpacity
      style={[styles.headerBtn, isPlaying && styles.headerBtnActive]}
      onPress={handleToggleSpeak}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Stop speaking' : 'Speak screen text'}
    >
      <Text style={styles.headerIcon}>{isPlaying ? '⏹️' : '🔊'}</Text>
      {label && <Text style={styles.headerLabel}>{label}</Text>}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  headerBtn: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: SPACING.sm,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  headerBtnActive: {
    backgroundColor: COLORS.actionGreenLight,
    borderColor: COLORS.actionGreen,
  },
  headerIcon: {
    fontSize: 20,
  },
  headerLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  floatingBtn: {
    position: 'absolute',
    right: SPACING.md,
    bottom: SPACING.xl,
    minWidth: 64,
    minHeight: 64,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.deepGreen,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    zIndex: 999,
  },
  btnActive: {
    backgroundColor: COLORS.actionRed,
  },
  floatingIcon: {
    fontSize: 24,
  },
  floatingLabel: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '800',
  },
  bannerBtn: {
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginVertical: SPACING.xs,
    gap: SPACING.sm,
    minHeight: 48,
  },
  bannerActive: {
    backgroundColor: COLORS.greenSurface,
    borderColor: COLORS.actionGreen,
  },
  bannerIcon: {
    fontSize: 22,
  },
  bannerTextCol: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  bannerSubtitle: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
