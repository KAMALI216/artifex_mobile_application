import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type RealtimeSubscriptionStatus =
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'CHANNEL_ERROR'
  | 'CONNECTING'
  | 'DISCONNECTED';

export type NotificationChangeCallback = (unreadCount: number, payload?: any) => void;

/**
 * Singleton Notification Realtime Manager
 *
 * Ensures:
 * 1. Exactly ONE Supabase Realtime channel is maintained per authenticated user.
 * 2. Every `.on('postgres_changes', ...)` listener is registered BEFORE `.subscribe()`.
 * 3. Never attaches listeners to an already-subscribed channel.
 * 4. Multiple HeaderActions or screens (e.g. tabs) share the same channel without duplicating subscriptions.
 * 5. Lifecycle states (SUBSCRIBED, CHANNEL_ERROR, TIMED_OUT, CLOSED) are robustly handled.
 * 6. Correctly filters by `user_id=eq.${userId}` on public.notifications.
 * 7. When the user logs out or switches accounts, the previous channel is cleanly removed via `supabase.removeChannel()`.
 */
class NotificationRealtimeManager {
  private currentUserId: string | null = null;
  private activeChannel: RealtimeChannel | null = null;
  private status: RealtimeSubscriptionStatus = 'DISCONNECTED';
  private unreadCount: number = 0;
  private listeners: Set<NotificationChangeCallback> = new Set();
  private teardownTimer: NodeJS.Timeout | null = null;
  private isFetchingCount: boolean = false;

  public getStatus(): RealtimeSubscriptionStatus {
    return this.status;
  }

  public getCachedUnreadCount(): number {
    return this.unreadCount;
  }

  /**
   * Fetch current unread notifications count from Supabase.
   */
  public async fetchUnreadCount(userId?: string | null): Promise<number> {
    const targetUserId = userId || this.currentUserId;
    if (!targetUserId || targetUserId.startsWith('guest-')) {
      this.unreadCount = 0;
      this.notifyListeners();
      return 0;
    }

    if (this.isFetchingCount) return this.unreadCount;
    this.isFetchingCount = true;

    try {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', targetUserId)
        .is('read_at', null);

      if (!error && typeof count === 'number') {
        this.unreadCount = count;
        this.notifyListeners();
      }
    } catch (err) {
      console.warn('[NotificationRealtime] Error fetching unread count:', err);
    } finally {
      this.isFetchingCount = false;
    }

    return this.unreadCount;
  }

  /**
   * Subscribe a component to live notifications for a user.
   * Multiple callers share the single channel safely.
   */
  public subscribe(
    userId: string | null | undefined,
    callback?: NotificationChangeCallback
  ): () => void {
    // Guest or unauthenticated users don't maintain realtime channels
    if (!userId || userId.startsWith('guest-')) {
      if (callback) callback(0);
      return () => {};
    }

    // Cancel any pending grace-period teardown
    if (this.teardownTimer) {
      clearTimeout(this.teardownTimer);
      this.teardownTimer = null;
    }

    if (callback) {
      this.listeners.add(callback);
      // Immediately deliver current count
      callback(this.unreadCount);
    }

    // If user changed, tear down previous user's channel immediately
    if (this.currentUserId && this.currentUserId !== userId) {
      this.cleanupCurrentChannel();
      this.unreadCount = 0;
    }

    this.currentUserId = userId;

    // Check if channel already exists and is healthy
    if (!this.activeChannel) {
      this.initChannel(userId);
    } else {
      // Refresh count to be sure
      this.fetchUnreadCount(userId);
    }

    // Return unsubscription cleanup for this listener
    return () => {
      if (callback) {
        this.listeners.delete(callback);
      }

      // If all listeners unmounted (e.g. user navigated out of all screens with headers),
      // keep alive for 3 seconds to avoid reconnect thrashing during rapid tab switches.
      if (this.listeners.size === 0) {
        this.teardownTimer = setTimeout(() => {
          if (this.listeners.size === 0) {
            this.cleanupCurrentChannel();
          }
        }, 3000);
      }
    };
  }

  /**
   * Internal initialization of the Supabase Realtime channel.
   * Guaranteed:
   * 1. Remove any stale/dangling channel instances with this topic.
   * 2. Register all `.on('postgres_changes', ...)` listeners BEFORE `.subscribe()`.
   * 3. Attach state change observer.
   */
  private initChannel(userId: string) {
    const channelTopic = `public:notifications:user:${userId}`;

    // Clean up any existing channels in client cache with this topic
    try {
      const existingChannels = supabase.getChannels();
      for (const ch of existingChannels) {
        if (ch.topic === `realtime:${channelTopic}` || ch.topic === channelTopic) {
          supabase.removeChannel(ch).catch(() => {});
        }
      }
    } catch {
      // Ignore channel inspection errors
    }

    this.status = 'CONNECTING';

    // 1. Create fresh channel
    const channel = supabase.channel(channelTopic);

    // 2. Register all callbacks BEFORE calling subscribe()
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        // When any notification is inserted, updated, or deleted for this user
        this.fetchUnreadCount(userId).then((count) => {
          this.notifyListeners(payload);
        });
      }
    );

    // 3. Call subscribe() with lifecycle state handling
    channel.subscribe((status, err) => {
      this.status = status as RealtimeSubscriptionStatus;

      if (status === 'SUBSCRIBED') {
        // Channel is live - fetch fresh count
        this.fetchUnreadCount(userId);
      } else if (status === 'CHANNEL_ERROR') {
        console.warn(`[NotificationRealtime] Channel error for user ${userId}:`, err?.message || err);
      } else if (status === 'TIMED_OUT') {
        console.warn(`[NotificationRealtime] Channel timed out for user ${userId}`);
      } else if (status === 'CLOSED') {
        // Channel closed
        this.status = 'CLOSED';
      }
    });

    this.activeChannel = channel;

    // Fetch initial count
    this.fetchUnreadCount(userId);
  }

  /**
   * Notify all registered component listeners with latest count and optional payload.
   */
  private notifyListeners(payload?: any) {
    this.listeners.forEach((listener) => {
      try {
        listener(this.unreadCount, payload);
      } catch (err) {
        console.warn('[NotificationRealtime] Error in notification listener callback:', err);
      }
    });
  }

  /**
   * Clean up the current channel instance.
   */
  public cleanupCurrentChannel() {
    if (this.teardownTimer) {
      clearTimeout(this.teardownTimer);
      this.teardownTimer = null;
    }

    if (this.activeChannel) {
      const ch = this.activeChannel;
      this.activeChannel = null;
      try {
        supabase.removeChannel(ch).catch(() => {});
      } catch (e) {
        console.warn('[NotificationRealtime] removeChannel error:', e);
      }
    }

    this.status = 'DISCONNECTED';
    this.currentUserId = null;
  }

  /**
   * Reset everything (e.g. on user sign out).
   */
  public reset() {
    this.listeners.clear();
    this.unreadCount = 0;
    this.cleanupCurrentChannel();
  }
}

export const notificationRealtime = new NotificationRealtimeManager();
