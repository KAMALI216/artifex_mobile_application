import { StyleSheet } from 'react-native';
import { COLORS } from './colors';

/**
 * Accessible Typography Styles supporting System Font Scaling.
 */
export const TYPOGRAPHY = StyleSheet.create({
  displayLarge: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
    lineHeight: 36,
  },
  titleLarge: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 28,
  },
  titleMedium: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 24,
  },
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '400',
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textOnPrimary,
    letterSpacing: 0.2,
  },
  priceNumber: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  keypadNumber: {
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  h1: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 32,
  },
  h2: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 26,
  },
  h3: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  body: {
    fontSize: 14,
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  bodySmall: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 16,
  },
  button: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textInverse,
    lineHeight: 18,
  },
});
