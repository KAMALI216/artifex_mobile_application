import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';

interface NumericKeypadProps {
  value: string; // string representation of number or amount
  onChange: (newValue: string) => void;
  onConfirm?: () => void;
  showQuickChips?: boolean;
  currencyPrefix?: boolean;
  maxValue?: number;
  languageCode?: string;
}

export const NumericKeypad: React.FC<NumericKeypadProps> = ({
  value,
  onChange,
  onConfirm,
  showQuickChips = true,
  currencyPrefix = true,
  maxValue = 10000000,
  languageCode,
}) => {
  const { t, i18n } = useTranslation('common');
  const activeLang = languageCode || i18n.language || 'en';
  const handleDigitPress = (digit: string) => {
    speechService.triggerHaptic('light');
    if (value === '0' && digit !== '.') {
      onChange(digit);
      return;
    }
    const nextVal = value + digit;
    const num = parseFloat(nextVal);
    if (!isNaN(num) && num <= maxValue) {
      onChange(nextVal);
    }
  };

  const handleBackspace = () => {
    speechService.triggerHaptic('medium');
    if (value.length <= 1) {
      onChange('0');
    } else {
      onChange(value.slice(0, -1));
    }
  };

  const handleClear = () => {
    speechService.triggerHaptic('warning');
    onChange('0');
  };

  const handleQuickAdd = (amount: number) => {
    speechService.triggerHaptic('medium');
    const current = parseFloat(value) || 0;
    const next = current + amount;
    if (next <= maxValue) {
      onChange(next.toString());
    }
  };

  const handleSpeakValue = () => {
    speechService.triggerHaptic('light');
    const num = parseFloat(value) || 0;
    const formatted = formatCurrency(num, activeLang);
    speechService.speak(formatted, activeLang);
  };

  const numericValue = parseFloat(value) || 0;

  return (
    <View style={styles.container}>
      {/* Display Card */}
      <View style={styles.displayCard}>
        <View style={styles.displayHeader}>
          <Text style={styles.displayLabel}>
            {currencyPrefix ? t('amount') : t('number')}
          </Text>
          <TouchableOpacity
            style={styles.speakerBtn}
            onPress={handleSpeakValue}
            accessibilityLabel="Speak entered amount"
          >
            <Text style={styles.speakerIcon}>🔊</Text>
          </TouchableOpacity>
        </View>

        <Text
          style={styles.displayText}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityRole="text"
          accessibilityLabel={`Entered amount ${currencyPrefix ? formatCurrency(numericValue, activeLang) : value}`}
        >
          {currencyPrefix ? formatCurrency(numericValue, activeLang) : value || '0'}
        </Text>
      </View>

      {/* Quick Amount Chips */}
      {showQuickChips && (
        <View style={styles.quickChipsRow}>
          {[100, 500, 1000, 5000].map((amt) => (
            <TouchableOpacity
              key={amt}
              style={styles.chip}
              onPress={() => handleQuickAdd(amt)}
              accessibilityLabel={`Add ${amt} rupees`}
            >
              <Text style={styles.chipText}>+{amt}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* 4x3 Keypad Grid */}
      <View style={styles.grid}>
        {[
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['C', '0', '⌫'],
        ].map((row, rIdx) => (
          <View key={`row-${rIdx}`} style={styles.row}>
            {row.map((btn) => {
              const isAction = btn === 'C' || btn === '⌫';
              const isClear = btn === 'C';

              return (
                <TouchableOpacity
                  key={btn}
                  style={[
                    styles.key,
                    isAction && styles.actionKey,
                    isClear && styles.clearKey,
                  ]}
                  onPress={() => {
                    if (btn === 'C') handleClear();
                    else if (btn === '⌫') handleBackspace();
                    else handleDigitPress(btn);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    btn === 'C' ? 'Clear' : btn === '⌫' ? 'Backspace' : `Number ${btn}`
                  }
                >
                  <Text
                    style={[
                      styles.keyText,
                      isAction && styles.actionKeyText,
                      isClear && styles.clearKeyText,
                    ]}
                  >
                    {btn}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Optional Large Confirm Button */}
      {onConfirm && (
        <TouchableOpacity
          style={styles.confirmBtn}
          onPress={() => {
            speechService.triggerHaptic('success');
            onConfirm();
          }}
          accessibilityRole="button"
          accessibilityLabel="Confirm Amount"
        >
          <Text style={styles.confirmIcon}>✅</Text>
          <Text style={styles.confirmText}>{t('confirm')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: SPACING.sm,
  },
  displayCard: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.terracottaLight,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  displayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 4,
  },
  displayLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  speakerBtn: {
    padding: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
  },
  speakerIcon: {
    fontSize: 18,
  },
  displayText: {
    fontSize: 36,
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginVertical: 4,
  },
  quickChipsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    gap: SPACING.xs,
  },
  chip: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  grid: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  key: {
    flex: 1,
    height: 64, // Large 64dp touch target for low-literacy artisans
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  actionKey: {
    backgroundColor: COLORS.creamMuted,
  },
  clearKey: {
    backgroundColor: COLORS.actionRedLight,
    borderColor: COLORS.actionRed,
  },
  keyText: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  actionKeyText: {
    fontSize: 22,
    color: COLORS.textSecondary,
  },
  clearKeyText: {
    color: COLORS.actionRed,
  },
  confirmBtn: {
    height: 56,
    backgroundColor: COLORS.actionGreen,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.md,
    gap: SPACING.sm,
  },
  confirmIcon: {
    fontSize: 22,
  },
  confirmText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
});
