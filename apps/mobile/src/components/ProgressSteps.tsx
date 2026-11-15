import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING } from '../theme/spacing';

export interface ProgressStepsProps {
  totalSteps: number;
  currentStep: number; // 0-indexed
}

export const ProgressSteps: React.FC<ProgressStepsProps> = ({
  totalSteps,
  currentStep,
}) => {
  return (
    <View style={styles.container} accessibilityRole="progressbar">
      {Array.from({ length: totalSteps }).map((_, index) => {
        const isCompleted = index < currentStep;
        const isActive = index === currentStep;

        return (
          <View
            key={index}
            style={[
              styles.dot,
              isCompleted && styles.completedDot,
              isActive && styles.activeDot,
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.creamBorder,
  },
  activeDot: {
    width: 28,
    borderRadius: 5,
    backgroundColor: COLORS.terracotta,
  },
  completedDot: {
    backgroundColor: COLORS.deepGreen,
  },
});
