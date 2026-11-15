import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';

interface QualityScoreRingProps {
  score: number; // 0 to 100
  issues?: Array<{ key: string; icon: string; label: string }>;
  size?: number;
}

export const QualityScoreRing: React.FC<QualityScoreRingProps> = ({
  score,
  issues = [],
  size = 84,
}) => {
  const { t } = useTranslation('artisan');
  const isExcellent = score >= 80;
  const isModerate = score >= 60 && score < 80;

  const scoreColor = isExcellent
    ? COLORS.actionGreen
    : isModerate
    ? COLORS.actionAmber
    : COLORS.actionRed;

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: scoreColor,
          },
        ]}
      >
        <Text style={[styles.scoreNumber, { color: scoreColor }]}>{score}</Text>
        <Text style={styles.scoreScale}>/100</Text>
      </View>

      <View style={styles.badgeCol}>
        <Text style={[styles.statusText, { color: scoreColor }]}>
          {isExcellent
            ? t('qualityReady')
            : isModerate
            ? t('qualityEnhanced')
            : t('qualityNeedsWork')}
        </Text>

        {issues.length > 0 && (
          <View style={styles.issuesRow}>
            {issues.map((iss) => (
              <View key={iss.key} style={styles.issueChip}>
                <Text style={styles.issueIcon}>{iss.icon}</Text>
                <Text style={styles.issueLabel}>{iss.label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  ring: {
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.creamSurface,
  },
  scoreNumber: {
    fontSize: 22,
    fontWeight: '900',
  },
  scoreScale: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '700',
    marginTop: -2,
  },
  badgeCol: {
    flex: 1,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  issuesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  issueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    gap: 3,
  },
  issueIcon: {
    fontSize: 12,
  },
  issueLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
});
