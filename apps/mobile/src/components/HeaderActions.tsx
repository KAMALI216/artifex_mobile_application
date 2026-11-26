import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { UserAvatar } from '@/components/UserAvatar';
import { notificationRealtime } from '@/services/notificationRealtime';

interface HeaderActionsProps {
  role?: 'artisan' | 'buyer';
}

export function HeaderActions({ role = 'artisan' }: HeaderActionsProps) {
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const isGuest = useAuthStore((state) => state.isGuest);
  const [unreadCount, setUnreadCount] = useState<number>(() =>
    notificationRealtime.getCachedUnreadCount()
  );

  useEffect(() => {
    if (!user?.id || isGuest) {
      setUnreadCount(0);
      return;
    }

    // Subscribe to unified realtime notification manager
    // Registers .on('postgres_changes', ...) before .subscribe() and prevents duplicate channel errors
    const unsubscribe = notificationRealtime.subscribe(user.id, (count) => {
      setUnreadCount(count);
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id, isGuest]);

  const handleNotificationPress = () => {
    router.push('/notifications' as any);
  };

  const handleProfilePress = () => {
    const target = role === 'buyer' ? '/(buyer)/profile' : '/(artisan)/profile';
    router.push(target as any);
  };

  return (
    <View style={styles.container}>
      {/* Notification Bell Icon */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={handleNotificationPress}
        accessibilityLabel={`Notifications, ${unreadCount} unread`}
        accessibilityRole="button"
      >
        <Text style={styles.iconText}>🔔</Text>
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {/* User Profile Avatar / Icon */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={handleProfilePress}
        accessibilityLabel={`View ${role} profile`}
        accessibilityRole="button"
      >
        <UserAvatar
          avatarUrl={profile?.avatar_url}
          name={profile?.full_name}
          role={role}
          size={32}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: SPACING.md,
    gap: SPACING.xs,
  },
  actionBtn: {
    padding: 6,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    minWidth: 38,
    minHeight: 38,
  },
  iconText: {
    fontSize: 20,
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: COLORS.actionRed,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  avatarCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.creamMuted,
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
});
