import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { router, Stack } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { supabase } from '@/services/supabase';
import { UserAvatar } from '@/components/UserAvatar';
import { notificationRealtime } from '@/services/notificationRealtime';

interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  payload: {
    title?: string;
    body?: string;
    message?: string;
    conversation_id?: string;
    order_id?: string;
    rfq_id?: string;
    quote_id?: string;
    sender_name?: string;
    artisan_name?: string;
    status?: string;
    created_at?: string;
    [key: string]: any;
  };
  read_at: string | null;
  created_at: string;
}

export default function NotificationsScreen() {
  const user = useAuthStore((state) => state.user);
  const userRole = useAuthStore((state) => state.role) || 'artisan';
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const isGuest = useAuthStore((state) => state.isGuest);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const fetchNotifications = useCallback(async () => {
    if (!user?.id || isGuest) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setNotifications(data as NotificationItem[]);
      }
    } catch (err) {
      console.warn('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id, isGuest]);

  useEffect(() => {
    fetchNotifications();

    if (!user?.id || isGuest) return;

    // Real-time subscription to notifications via unified notificationRealtime manager
    // Avoids duplicate listeners, handles subscription states, and refreshes in sync with HeaderActions
    const unsubscribe = notificationRealtime.subscribe(user.id, () => {
      fetchNotifications();
    });

    return () => {
      unsubscribe();
    };
  }, [user?.id, isGuest, fetchNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  const markAllAsRead = async () => {
    speechService.triggerHaptic('medium');
    if (!user?.id || isGuest) return;

    try {
      const unreadIds = notifications.filter((n) => !n.read_at).map((n) => n.id);
      if (unreadIds.length === 0) return;

      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, read_at: n.read_at || now }))
      );

      await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('user_id', user.id)
        .is('read_at', null);
    } catch (err) {
      console.warn('Failed to mark all as read:', err);
    }
  };

  const handleNotificationPress = async (item: NotificationItem) => {
    speechService.triggerHaptic('light');

    // Mark as read in DB if unread
    if (!item.read_at && user?.id) {
      const now = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read_at: now } : n))
      );
      await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('id', item.id);
    }

    const { type, payload } = item;

    // Navigate to respective feature
    if (type === 'new_message' && payload.conversation_id) {
      if (userRole === 'buyer') {
        router.push({
          pathname: '/(buyer)/messages' as any,
          params: { conversationId: payload.conversation_id },
        });
      } else {
        router.push({
          pathname: '/(artisan)/messages' as any,
          params: { conversationId: payload.conversation_id },
        });
      }
    } else if (type === 'order_status_updated') {
      if (userRole === 'buyer') {
        router.push('/(buyer)/orders' as any);
      } else {
        router.push('/(artisan)/orders' as any);
      }
    } else if (type === 'rfq_quote_received' || type === 'rfq_quote_accepted' || type === 'rfq_quote_rejected') {
      if (userRole === 'buyer') {
        router.push({
          pathname: '/(buyer)/rfqs' as any,
          params: { rfqId: payload.rfq_id },
        });
      } else {
        router.push({
          pathname: '/(artisan)/opportunities' as any,
          params: { rfqId: payload.rfq_id },
        });
      }
    } else if (type === 'new_rfq_opportunity') {
      if (userRole === 'artisan') {
        router.push('/(artisan)/opportunities' as any);
      } else {
        router.push('/(buyer)/rfqs' as any);
      }
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'new_message':
        return '💬';
      case 'order_status_updated':
        return '📦';
      case 'rfq_quote_received':
        return '📋';
      case 'rfq_quote_accepted':
        return '🎉';
      case 'rfq_quote_rejected':
        return '❌';
      case 'new_rfq_opportunity':
        return '💡';
      default:
        return '🔔';
    }
  };

  const formatTimestamp = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      const diffMs = Date.now() - d.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return 'Yesterday';
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read_at;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const screenSpeech =
    selectedLanguage === 'ta'
      ? `அறிவிப்புகள் பக்கம். உங்களுக்கு ${unreadCount} புதிய அறிவிப்புகள் உள்ளன.`
      : selectedLanguage === 'hi'
        ? `अधिसूचनाएं। आपके पास ${unreadCount} बिना पढ़े संदेश और अपडेट हैं।`
        : `Notifications. You have ${unreadCount} unread notifications.`;

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: selectedLanguage === 'ta' ? 'அறிவிப்புகள்' : selectedLanguage === 'hi' ? 'अधिसूचनाएं' : 'Notifications',
          headerStyle: { backgroundColor: COLORS.surface },
          headerTintColor: COLORS.textPrimary,
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {unreadCount > 0 && (
                <TouchableOpacity onPress={markAllAsRead} style={styles.headerBtn}>
                  <Text style={styles.headerBtnText}>
                    {selectedLanguage === 'ta' ? 'அனைத்தையும் படிக்கவும்' : selectedLanguage === 'hi' ? 'सभी पढ़ें' : 'Mark all read'}
                  </Text>
                </TouchableOpacity>
              )}
              <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
            </View>
          ),
        }}
      />

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
            {selectedLanguage === 'ta' ? `அனைத்தும் (${notifications.length})` : selectedLanguage === 'hi' ? `सभी (${notifications.length})` : `All (${notifications.length})`}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'unread' && styles.filterChipActive]}
          onPress={() => setFilter('unread')}
        >
          <Text style={[styles.filterText, filter === 'unread' && styles.filterTextActive]}>
            {selectedLanguage === 'ta' ? `படிக்காதவை (${unreadCount})` : selectedLanguage === 'hi' ? `बिना पढ़े (${unreadCount})` : `Unread (${unreadCount})`}
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.terracotta} />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🔔</Text>
          <Text style={styles.emptyTitle}>
            {selectedLanguage === 'ta' ? 'அறிவிப்புகள் எதுவும் இல்லை' : selectedLanguage === 'hi' ? 'कोई सूचना नहीं है' : 'No notifications'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {selectedLanguage === 'ta'
              ? 'புதிய செய்திகள், ஆர்டர்கள் மற்றும் மேற்கோள்கள் இங்கு காட்டப்படும்.'
              : selectedLanguage === 'hi'
                ? 'नए संदेश, ऑर्डर और कोटेशन आने पर यहां दिखाई देंगे।'
                : 'Messages, order updates, and RFQ quotations will appear here.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.terracotta]} />}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isUnread = !item.read_at;
            const icon = getNotificationIcon(item.type);
            const title =
              item.payload?.title ||
              (item.type === 'new_message'
                ? `Message from ${item.payload?.sender_name || 'User'}`
                : item.type === 'order_status_updated'
                  ? 'Order Status Updated'
                  : 'Notification');
            const body = item.payload?.body || item.payload?.message || '';
            const timeAgo = formatTimestamp(item.created_at);

            return (
              <TouchableOpacity
                style={[styles.card, isUnread && styles.cardUnread]}
                onPress={() => handleNotificationPress(item)}
                activeOpacity={0.7}
              >
                {item.payload?.sender_name ? (
                  <View style={{ position: 'relative' }}>
                    <UserAvatar
                      avatarUrl={item.payload?.avatar_url}
                      name={item.payload?.sender_name}
                      role={userRole === 'artisan' ? 'buyer' : 'artisan'}
                      size={42}
                    />
                    <View style={styles.avatarMiniBadge}>
                      <Text style={{ fontSize: 10 }}>{icon}</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.iconCircle}>
                    <Text style={styles.typeIcon}>{icon}</Text>
                  </View>
                )}

                <View style={styles.textContainer}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.title, isUnread && styles.titleUnread]} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={styles.timestamp}>{timeAgo}</Text>
                  </View>
                  {body ? (
                    <Text style={styles.body} numberOfLines={2}>
                      {body}
                    </Text>
                  ) : null}
                </View>

                {isUnread && <View style={styles.unreadDot} />}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerBtn: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.sm,
  },
  headerBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  filterChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracottaDark,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardUnread: {
    backgroundColor: COLORS.creamSurface,
    borderColor: COLORS.terracottaLight,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  avatarMiniBadge: {
    position: 'absolute',
    bottom: -2,
    right: 4,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  typeIcon: {
    fontSize: 20,
  },
  textContainer: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: SPACING.xs,
  },
  titleUnread: {
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  timestamp: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  body: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.terracotta,
    marginLeft: SPACING.sm,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    marginTop: SPACING.md,
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
