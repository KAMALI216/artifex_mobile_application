import { useEffect, useRef } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface PostgresChangesOptions {
  event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  schema: string;
  table: string;
  filter?: string;
}

export interface PostgresChangeHandler {
  options: PostgresChangesOptions;
  callback: (payload: any) => void;
}

export type RealtimeLifecycleStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR' | 'CONNECTING';

export interface SafeSubscriptionConfig {
  /**
   * The stable topic name, e.g. 'orders:artisan:123' or 'orders:buyer:456'.
   * Any leading 'realtime:' prefix will be automatically stripped to avoid double-prefixing.
   */
  topic: string;
  /**
   * PostgreSQL change listeners to register BEFORE subscribe() is called.
   */
  changes: PostgresChangeHandler[];
  /**
   * Optional status observer for subscription lifecycle changes.
   */
  onStatus?: (status: RealtimeLifecycleStatus, err?: Error) => void;
  /**
   * Optional error callback when channel fails or times out.
   */
  onError?: (err: any) => void;
}

export interface SafeChannelSubscription {
  channel: RealtimeChannel;
  topic: string;
  unsubscribe: () => Promise<void>;
}

interface ManagedRegistryEntry {
  topic: string;
  channel: RealtimeChannel;
  refCount: number;
  callbacks: Set<(payload?: any) => void>;
  teardownTimer: any | null;
  status: RealtimeLifecycleStatus;
  changes: PostgresChangeHandler[];
}

/**
 * Singleton in-memory registry of active channels by stable topic name.
 * Prevents duplicate channel creation across React rerenders and navigation transitions.
 */
const channelRegistry = new Map<string, ManagedRegistryEntry>();

/**
 * Strips any leading 'realtime:' prefixes from a topic name to prevent
 * Supabase RealtimeClient from creating double-prefixed topics like 'realtime:realtime:...'.
 */
export function sanitizeRealtimeTopic(rawTopic: string): string {
  if (!rawTopic) return '';
  let cleaned = rawTopic.trim();
  while (cleaned.startsWith('realtime:')) {
    cleaned = cleaned.substring('realtime:'.length);
  }
  return cleaned.trim();
}

/**
 * Returns the stable channel topic for an artisan orders subscription.
 */
export function getArtisanOrdersTopic(artisanId: string): string {
  return `orders:artisan:${sanitizeRealtimeTopic(artisanId)}`;
}

/**
 * Returns the stable channel topic for a buyer orders subscription.
 */
export function getBuyerOrdersTopic(buyerId: string): string {
  return `orders:buyer:${sanitizeRealtimeTopic(buyerId)}`;
}

/**
 * Checks the status of a registered channel by topic.
 */
export function getRealtimeChannelStatus(topic: string): RealtimeLifecycleStatus | undefined {
  const cleanTopic = sanitizeRealtimeTopic(topic);
  return channelRegistry.get(cleanTopic)?.status;
}

/**
 * Returns the count of active subscriptions for a given topic or total active.
 */
export function getActiveSubscriptionCount(topic?: string): number {
  if (topic) {
    const cleanTopic = sanitizeRealtimeTopic(topic);
    return channelRegistry.get(cleanTopic)?.refCount || 0;
  }
  let total = 0;
  for (const entry of channelRegistry.values()) {
    total += entry.refCount;
  }
  return total;
}

/**
 * Creates or reuses a safe, stable Supabase Realtime channel subscription with:
 * 1. Automatic sanitization of doubly-prefixed topic names.
 * 2. Stable channel names (no random suffixes, predictable topic).
 * 3. Reference counting and reuse across component rerenders (prevents duplicate channels).
 * 4. Strict guarantee: all .on('postgres_changes', ...) callbacks are registered BEFORE .subscribe().
 * 5. Safe unmount cleanup with debounced teardown to handle fast remounts (Strict Mode/Fast Refresh).
 */
export function createSafeRealtimeSubscription(config: SafeSubscriptionConfig): SafeChannelSubscription {
  const stableTopic = sanitizeRealtimeTopic(config.topic);
  if (!stableTopic) {
    throw new Error('[realtimeLifecycle] Topic name cannot be empty');
  }

  // 1. Check if a managed channel already exists for this exact stable topic
  let entry = channelRegistry.get(stableTopic);

  if (entry) {
    // If a teardown timer was pending from a recent unmount, cancel it
    if (entry.teardownTimer) {
      clearTimeout(entry.teardownTimer);
      entry.teardownTimer = null;
    }

    entry.refCount++;

    // Register any new callbacks from config.changes
    for (const item of config.changes) {
      entry.callbacks.add(item.callback);
    }

    // Notify status to new subscriber
    config.onStatus?.(entry.status);

    const unsubscribe = async (): Promise<void> => {
      handleUnsubscribe(stableTopic, config.changes);
    };

    return {
      channel: entry.channel,
      topic: stableTopic,
      unsubscribe,
    };
  }

  // 2. Not in registry: check if an orphaned channel exists in supabase.getChannels()
  try {
    const existingChannels = supabase.getChannels();
    for (const ch of existingChannels) {
      if (ch.topic === `realtime:${stableTopic}` || ch.topic === stableTopic) {
        supabase.removeChannel(ch).catch(() => { });
        try {
          (supabase as any)?.realtime?._remove?.(ch);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // Ignore channel inspection errors
  }

  // 3. Create fresh channel instance using the STABLE topic
  const channel = supabase.channel(stableTopic);

  const initialCallbacks = new Set<(payload?: any) => void>();
  for (const item of config.changes) {
    initialCallbacks.add(item.callback);
  }

  entry = {
    topic: stableTopic,
    channel,
    refCount: 1,
    callbacks: initialCallbacks,
    teardownTimer: null,
    status: 'CONNECTING',
    changes: config.changes,
  };
  channelRegistry.set(stableTopic, entry);

  // 4. Strict guarantee: register all postgres_changes listeners BEFORE subscribe()
  for (const item of config.changes) {
    const isAlreadySubscribed = typeof (channel as any)._isSubscribed === 'function' && (channel as any)._isSubscribed();
    if (!isAlreadySubscribed) {
      channel.on(
        'postgres_changes' as any,
        item.options as any,
        (payload: any) => {
          // Dispatch to all active subscriber callbacks
          const currentEntry = channelRegistry.get(stableTopic);
          if (currentEntry) {
            for (const cb of currentEntry.callbacks) {
              try {
                cb(payload);
              } catch (err) {
                console.warn(`[realtimeLifecycle] Callback error on topic ${stableTopic}:`, err);
              }
            }
          }
        }
      );
    }
  }

  // 5. Call subscribe() with guarded status observer
  channel.subscribe((status, err) => {
    const normalizedStatus = status as RealtimeLifecycleStatus;
    const currentEntry = channelRegistry.get(stableTopic);
    if (currentEntry) {
      currentEntry.status = normalizedStatus;
    }

    if (status === 'CHANNEL_ERROR') {
      console.warn(`[realtimeLifecycle] Channel error on topic ${stableTopic}:`, err?.message || err);
      config.onError?.(err);
    } else if (status === 'TIMED_OUT') {
      console.warn(`[realtimeLifecycle] Channel timed out on topic ${stableTopic}`);
      config.onError?.(new Error(`Realtime channel timed out for ${stableTopic}`));
    }

    config.onStatus?.(normalizedStatus, err);
  });

  // 6. Return handle with safe unsubscribe
  const unsubscribe = async (): Promise<void> => {
    handleUnsubscribe(stableTopic, config.changes);
  };

  return {
    channel,
    topic: stableTopic,
    unsubscribe,
  };
}

/**
 * Handles unsubscribe and reference counting for stable channels.
 */
function handleUnsubscribe(stableTopic: string, changes: PostgresChangeHandler[]): void {
  const entry = channelRegistry.get(stableTopic);
  if (!entry) return;

  // Remove listener callbacks
  for (const item of changes) {
    entry.callbacks.delete(item.callback);
  }

  entry.refCount--;

  if (entry.refCount <= 0) {
    // Schedule teardown with 300ms grace period to handle fast remounts/Strict Mode
    entry.teardownTimer = setTimeout(() => {
      if (entry.refCount <= 0) {
        channelRegistry.delete(stableTopic);
        try {
          supabase.removeChannel(entry.channel).catch(() => { });
          try {
            (supabase as any)?.realtime?._remove?.(entry.channel);
          } catch {
            // ignore
          }
        } catch {
          // Safe teardown: never throw during unmount
        }
      }
    }, 300);
  }
}

/**
 * Helper to subscribe an artisan to real-time order updates for both 'orders' and 'order_events' tables.
 */
export function subscribeToArtisanOrders(
  artisanId: string,
  onOrdersChange: () => void,
  onError?: (err: any) => void
): SafeChannelSubscription {
  const topic = getArtisanOrdersTopic(artisanId);

  return createSafeRealtimeSubscription({
    topic,
    changes: [
      {
        options: {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `artisan_id=eq.${artisanId}`,
        },
        callback: onOrdersChange,
      },
      {
        options: {
          event: '*',
          schema: 'public',
          table: 'order_events',
        },
        callback: onOrdersChange,
      },
    ],
    onError,
  });
}

/**
 * Helper to subscribe a buyer to real-time order updates for both 'orders' and 'order_events' tables.
 */
export function subscribeToBuyerOrders(
  buyerId: string,
  onOrdersChange: () => void,
  onError?: (err: any) => void
): SafeChannelSubscription {
  const topic = getBuyerOrdersTopic(buyerId);

  return createSafeRealtimeSubscription({
    topic,
    changes: [
      {
        options: {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `buyer_id=eq.${buyerId}`,
        },
        callback: onOrdersChange,
      },
      {
        options: {
          event: '*',
          schema: 'public',
          table: 'order_events',
        },
        callback: onOrdersChange,
      },
    ],
    onError,
  });
}

/**
 * Clears all active channels and registry entries (useful for sign-out or test teardown).
 */
export async function cleanupAllRealtimeSubscriptions(): Promise<void> {
  const entries = Array.from(channelRegistry.values());
  channelRegistry.clear();

  for (const entry of entries) {
    if (entry.teardownTimer) {
      clearTimeout(entry.teardownTimer);
      entry.teardownTimer = null;
    }
    try {
      await supabase.removeChannel(entry.channel);
      try {
        (supabase as any)?.realtime?._remove?.(entry.channel);
      } catch {
        // ignore
      }
    } catch {
      // ignore
    }
  }
}

/**
 * React hook to safely subscribe to Supabase Realtime postgres_changes
 * with automatic cleanup on unmount or dependency change.
 */
export function useSafeRealtimeSubscription(
  config: SafeSubscriptionConfig | null | undefined,
  deps: any[] = []
): void {
  const configRef = useRef(config);
  configRef.current = config;

  useEffect(() => {
    if (!configRef.current) return;

    const sub = createSafeRealtimeSubscription(configRef.current);

    return () => {
      sub.unsubscribe();
    };
  }, deps);
}
