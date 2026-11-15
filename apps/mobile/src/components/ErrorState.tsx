import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { Button } from './Button';
import { speechService } from '../services/speech';

export interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  language?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  message,
  onRetry,
  language = 'hi',
}) => {
  const handleSpeak = () => {
    speechService.speak(message, language);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>⚠️</Text>
      <Text style={[TYPOGRAPHY.titleMedium, styles.title]}>Something went wrong</Text>
      <Text style={[TYPOGRAPHY.bodyMedium, styles.message]}>{message}</Text>

      <View style={styles.buttonRow}>
        <Button
          label="Listen"
          variant="secondary"
          onPress={handleSpeak}
          style={styles.btn}
        />
        {onRetry && (
          <Button
            label="Try Again"
            variant="primary"
            onPress={onRetry}
            style={styles.btn}
          />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    backgroundColor: COLORS.creamSurface,
    borderRadius: 16,
    margin: SPACING.md,
  },
  icon: {
    fontSize: 48,
    marginBottom: SPACING.sm,
  },
  title: {
    color: COLORS.actionRed,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  message: {
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  btn: {
    minWidth: 120,
  },
});
