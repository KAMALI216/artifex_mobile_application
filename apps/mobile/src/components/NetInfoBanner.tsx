import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNetworkStore } from '@/stores/networkStore';
import { useOutboxStore, outboxService } from '@/services/outbox';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { speechService } from '@/services/speech';

export const NetInfoBanner: React.FC = () => {
  const { t, i18n } = useTranslation('common');
  const lang = i18n.language || 'en';
  const isConnected = useNetworkStore((state) => state.isConnected);
  const queue = useOutboxStore((state) => state.queue);
  const isSyncing = useOutboxStore((state) => state.isSyncing);

  if (isConnected && queue.length === 0) {
    return null;
  }

  const handleManualSync = async () => {
    speechService.triggerHaptic('medium');
    await outboxService.syncAll();
  };

  const handleSpeakOfflineStatus = () => {
    speechService.triggerHaptic('light');
    if (!isConnected) {
      speechService.speak(
        t('offlineBanner'),
        lang
      );
    } else if (queue.length > 0) {
      speechService.speak(
        `${queue.length} items syncing.`,
        lang
      );
    }
  };

  return (
    <View
      style={[
        styles.banner,
        !isConnected ? styles.bannerOffline : styles.bannerSyncing,
      ]}
      accessibilityRole="alert"
      accessibilityLabel={
        !isConnected
          ? `Offline mode. ${queue.length} items queued.`
          : `Syncing ${queue.length} items.`
      }
    >
      <TouchableOpacity
        style={styles.contentRow}
        onPress={handleSpeakOfflineStatus}
        activeOpacity={0.8}
      >
        <Text style={styles.icon}>{!isConnected ? '📡' : '🔄'}</Text>
        <View style={styles.textContainer}>
          <Text style={styles.title}>
            {!isConnected
              ? t('offlineMode')
              : t('syncing')}
          </Text>
          <Text style={styles.subtitle}>
            {!isConnected
              ? queue.length > 0
                ? `${queue.length} items queued`
                : t('syncDescription')
              : `${queue.length} records syncing to server...`}
          </Text>
        </View>
      </TouchableOpacity>

      {isConnected && queue.length > 0 && (
        <TouchableOpacity
          style={styles.syncButton}
          onPress={handleManualSync}
          disabled={isSyncing}
          accessibilityRole="button"
          accessibilityLabel="Sync queued items now"
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color={COLORS.textInverse} />
          ) : (
            <Text style={styles.syncButtonText}>{lang === 'ta' ? 'ஒத்திசை' : lang === 'hi' ? 'सिंक करें' : 'Sync Now'}</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 1000,
  },
  bannerOffline: {
    backgroundColor: COLORS.actionAmber,
  },
  bannerSyncing: {
    backgroundColor: COLORS.deepGreen,
  },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 18,
    marginRight: SPACING.sm,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: COLORS.textInverse,
    fontWeight: '700',
    fontSize: 12,
  },
  subtitle: {
    color: COLORS.creamMuted,
    fontSize: 11,
  },
  syncButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    marginLeft: SPACING.sm,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncButtonText: {
    color: COLORS.textInverse,
    fontSize: 12,
    fontWeight: '700',
  },
});
