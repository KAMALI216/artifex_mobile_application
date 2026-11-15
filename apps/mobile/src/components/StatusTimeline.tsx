import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';
import { useTranslation } from 'react-i18next';

export interface TimelineStep {
  key: string;
  label: string;
  icon: string;
  date?: string;
  description?: string;
}

interface StatusTimelineProps {
  currentStatus: string;
  steps?: TimelineStep[];
  onStepPress?: (step: TimelineStep) => void;
  languageCode?: string;
}

const DEFAULT_ORDER_STEPS: TimelineStep[] = [
  { key: 'enquiry', label: 'Enquiry', icon: '💬', description: 'Buyer sent inquiry' },
  { key: 'confirmed', label: 'Confirmed', icon: '📝', description: 'Order confirmed and advance received' },
  { key: 'in_production', label: 'In Production', icon: '🔨', description: 'Artisan crafting product' },
  { key: 'ready_to_ship', label: 'Ready to Ship', icon: '📦', description: 'Quality checked and packed' },
  { key: 'shipped', label: 'Shipped', icon: '🚚', description: 'Handed over to logistics partner' },
  { key: 'delivered', label: 'Delivered', icon: '✅', description: 'Delivered and payment settled' },
];

export const StatusTimeline: React.FC<StatusTimelineProps> = ({
  currentStatus,
  steps = DEFAULT_ORDER_STEPS,
  onStepPress,
  languageCode = 'en',
}) => {
  const { i18n } = useTranslation();
  const lang = languageCode || i18n.language || 'en';

  const currentIndex = steps.findIndex((s) => s.key === currentStatus);
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  const handleSpeakStep = (step: TimelineStep, statusState: string) => {
    speechService.triggerHaptic('light');
    const speechText = `${step.label}. ${step.description || ''}. Status: ${statusState}`;
    speechService.speak(speechText, lang);
  };

  return (
    <View style={styles.container} accessibilityRole="list" accessibilityLabel="Order Status Timeline">
      {steps.map((step, index) => {
        const isCompleted = index < activeIdx;
        const isActive = index === activeIdx;
        const isPending = index > activeIdx;

        let statusText = lang === 'ta' ? 'நிலுவையில்' : lang === 'hi' ? 'लंबित' : 'Pending';
        if (isCompleted) statusText = lang === 'ta' ? 'முடிந்தது' : lang === 'hi' ? 'पूर्ण' : 'Completed';
        if (isActive) statusText = lang === 'ta' ? 'தற்போதைய நிலை' : lang === 'hi' ? 'वर्तमान स्थिति' : 'Current Stage';

        return (
          <View key={step.key} style={styles.stepRow}>
            {/* Left timeline indicator */}
            <View style={styles.indicatorContainer}>
              <View
                style={[
                  styles.circle,
                  isCompleted && styles.circleCompleted,
                  isActive && styles.circleActive,
                  isPending && styles.circlePending,
                ]}
              >
                <Text style={styles.stepIcon}>{step.icon}</Text>
              </View>
              {index < steps.length - 1 && (
                <View
                  style={[
                    styles.connectorLine,
                    index < activeIdx ? styles.connectorCompleted : styles.connectorPending,
                  ]}
                />
              )}
            </View>

            {/* Content card */}
            <View
              style={[
                styles.contentCard,
                isActive && styles.contentCardActive,
                isCompleted && styles.contentCardCompleted,
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.cardPressArea}
                onPress={() => {
                  onStepPress?.(step);
                  handleSpeakStep(step, statusText);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${step.label}, ${statusText}`}
              >
                <View style={styles.headerRow}>
                  <Text style={[styles.stepLabel, isActive && styles.stepLabelActive]}>
                    {step.label}
                  </Text>
                  <View style={styles.speakerSpacer} />
                </View>

                {step.description && (
                  <Text style={styles.stepDesc}>{step.description}</Text>
                )}

                <View style={styles.footerRow}>
                  <Text
                    style={[
                      styles.statusBadge,
                      isCompleted && styles.badgeCompleted,
                      isActive && styles.badgeActive,
                      isPending && styles.badgePending,
                    ]}
                  >
                    {statusText}
                  </Text>
                  {step.date && <Text style={styles.dateText}>{step.date}</Text>}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="button"
                style={[styles.speakerBtn, styles.speakerFloating]}
                onPress={() => handleSpeakStep(step, statusText)}
                accessibilityLabel="Speak stage info"
              >
                <Text style={styles.speakerIcon}>🔊</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: SPACING.md,
  },
  stepRow: {
    flexDirection: 'row',
    marginBottom: SPACING.sm,
  },
  indicatorContainer: {
    alignItems: 'center',
    width: 52,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.creamMuted,
    borderWidth: 2,
    borderColor: COLORS.borderDark,
    zIndex: 2,
  },
  circleCompleted: {
    backgroundColor: COLORS.actionGreenLight,
    borderColor: COLORS.actionGreen,
  },
  circleActive: {
    backgroundColor: COLORS.terracottaLight,
    borderColor: COLORS.terracotta,
    borderWidth: 3,
  },
  circlePending: {
    backgroundColor: COLORS.surfaceRaised,
    borderColor: COLORS.border,
    opacity: 0.7,
  },
  stepIcon: {
    fontSize: 20,
  },
  connectorLine: {
    width: 3,
    flex: 1,
    minHeight: 28,
  },
  connectorCompleted: {
    backgroundColor: COLORS.actionGreen,
  },
  connectorPending: {
    backgroundColor: COLORS.border,
  },
  contentCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginLeft: SPACING.sm,
    marginBottom: SPACING.sm,
    position: 'relative',
  },
  cardPressArea: {
    padding: SPACING.md,
  },
  speakerFloating: {
    position: 'absolute',
    top: SPACING.sm,
    right: SPACING.sm,
    zIndex: 2,
  },
  speakerSpacer: {
    width: 32,
    height: 24,
  },
  contentCardActive: {
    borderColor: COLORS.terracotta,
    backgroundColor: COLORS.cream,
    borderWidth: 2,
  },
  contentCardCompleted: {
    borderColor: COLORS.actionGreen,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  stepLabelActive: {
    color: COLORS.terracottaDark,
  },
  speakerBtn: {
    padding: SPACING.xs,
    marginLeft: SPACING.xs,
  },
  speakerIcon: {
    fontSize: 18,
  },
  stepDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
  },
  badgeCompleted: {
    backgroundColor: COLORS.actionGreenLight,
    color: COLORS.actionGreen,
  },
  badgeActive: {
    backgroundColor: COLORS.terracottaLight,
    color: COLORS.terracottaDark,
  },
  badgePending: {
    backgroundColor: COLORS.creamMuted,
    color: COLORS.textMuted,
  },
  dateText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
