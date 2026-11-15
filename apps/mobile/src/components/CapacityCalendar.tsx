import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';

export interface CapacityDay {
  day: string; // e.g. 'Mon', 'Tue'
  date: string; // e.g. '28 Oct'
  committedUnits: number;
  maxUnits: number;
}

interface CapacityCalendarProps {
  days: CapacityDay[];
  weeklyCommitted: number;
  weeklyCapacity: number;
  onSelectDay?: (day: CapacityDay) => void;
}

export const CapacityCalendar: React.FC<CapacityCalendarProps> = ({
  days,
  weeklyCommitted,
  weeklyCapacity,
  onSelectDay,
}) => {
  const utilizationPct = Math.min(100, Math.round((weeklyCommitted / Math.max(1, weeklyCapacity)) * 100));
  const isNearCapacity = utilizationPct >= 85;

  const handleSpeakSummary = () => {
    speechService.triggerHaptic('light');
    speechService.speak(
      `Weekly workload is at ${utilizationPct}% capacity. ${weeklyCommitted} of ${weeklyCapacity} units committed.`
    );
  };

  return (
    <View style={styles.container} testID="capacity-calendar-widget">
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Workshop Capacity & Workload</Text>
          <Text style={styles.subtitle}>
            {weeklyCommitted} committed / {weeklyCapacity} max weekly units
          </Text>
        </View>

        <TouchableOpacity
          testID="speak-capacity-btn"
          style={styles.speakBtn}
          onPress={handleSpeakSummary}
        >
          <Text style={styles.speakIcon}>🔊</Text>
        </TouchableOpacity>
      </View>

      {/* Utilization Bar */}
      <View style={styles.progressBarBg}>
        <View
          testID="capacity-utilization-bar"
          style={[
            styles.progressBarFill,
            { width: `${utilizationPct}%` },
            isNearCapacity && styles.barHighLoad,
          ]}
        />
      </View>
      <View style={styles.utilizationRow}>
        <Text style={styles.utilizationText}>{utilizationPct}% Allocated</Text>
        {isNearCapacity && (
          <Text style={styles.warningText}>⚠️ Near Max Capacity</Text>
        )}
      </View>

      {/* Daily Breakdown Columns */}
      <View style={styles.daysRow}>
        {days.map((item, idx) => {
          const dayPct = Math.min(100, Math.round((item.committedUnits / Math.max(1, item.maxUnits)) * 100));
          const isFull = dayPct >= 100;

          return (
            <TouchableOpacity
              key={idx}
              testID={`capacity-day-${item.day}`}
              style={styles.dayCol}
              onPress={() => onSelectDay?.(item)}
            >
              <Text style={styles.dayText}>{item.day}</Text>
              <View style={styles.dayPill}>
                <View
                  style={[
                    styles.dayPillFill,
                    { height: `${dayPct}%` },
                    isFull && styles.dayPillFull,
                  ]}
                />
              </View>
              <Text style={styles.unitsText}>{item.committedUnits}u</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  speakBtn: {
    padding: SPACING.xs,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  speakIcon: {
    fontSize: 16,
  },
  progressBarBg: {
    height: 10,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginTop: SPACING.xs,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.aiTeal,
    borderRadius: RADIUS.full,
  },
  barHighLoad: {
    backgroundColor: COLORS.actionAmber,
  },
  utilizationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  utilizationText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.actionAmber,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.creamBorder,
  },
  dayCol: {
    alignItems: 'center',
    flex: 1,
  },
  dayText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  dayPill: {
    width: 14,
    height: 50,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  dayPillFill: {
    width: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
  },
  dayPillFull: {
    backgroundColor: COLORS.actionRed,
  },
  unitsText: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 4,
    fontWeight: '600',
  },
});
