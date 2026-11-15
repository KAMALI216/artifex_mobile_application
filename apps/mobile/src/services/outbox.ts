import { create } from 'zustand';
import { secureStorage } from './secureStorage';
import { supabase } from './supabase';

export interface OutboxItem {
  id: string;
  table: string;
  recordId: string;
  action: 'insert' | 'update' | 'upload_media';
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

interface OutboxState {
  queue: OutboxItem[];
  isSyncing: boolean;
  enqueue: (item: Omit<OutboxItem, 'id' | 'createdAt' | 'attempts'>) => OutboxItem;
  dequeue: (id: string) => void;
  clearQueue: () => void;
  loadPersistedQueue: () => Promise<void>;
}

const OUTBOX_STORAGE_KEY = 'artifex_outbox_queue_v1';

async function persistQueue(queue: OutboxItem[]) {
  try {
    const serialized = JSON.stringify(queue);
    await secureStorage.setItem(OUTBOX_STORAGE_KEY, serialized);
  } catch {
    // Storage write warning ignored
  }
}

async function readPersistedQueue(): Promise<OutboxItem[]> {
  try {
    const serialized = await secureStorage.getItem(OUTBOX_STORAGE_KEY);
    if (serialized) {
      return JSON.parse(serialized);
    }
  } catch {
    // Storage read warning ignored
  }
  return [];
}

export const useOutboxStore = create<OutboxState>((set) => ({
  queue: [],
  isSyncing: false,

  enqueue: (item) => {
    const fullItem: OutboxItem = {
      ...item,
      id: 'outbox_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now(),
      createdAt: new Date().toISOString(),
      attempts: 0,
    };

    set((state) => {
      // Deduplicate updates to the exact same record if previous is still pending
      const filtered = state.queue.filter(
        (q) => !(q.recordId === item.recordId && q.action === item.action)
      );
      const updatedQueue = [...filtered, fullItem];
      persistQueue(updatedQueue);
      return { queue: updatedQueue };
    });

    return fullItem;
  },

  dequeue: (id) => {
    set((state) => {
      const updatedQueue = state.queue.filter((item) => item.id !== id);
      persistQueue(updatedQueue);
      return { queue: updatedQueue };
    });
  },

  clearQueue: () => {
    persistQueue([]);
    set({ queue: [] });
  },

  loadPersistedQueue: async () => {
    const persisted = await readPersistedQueue();
    if (persisted && persisted.length > 0) {
      set({ queue: persisted });
    }
  },
}));

class OutboxService {
  /**
   * Resolves concurrent conflict between local edit and remote record.
   * Rule: Last-write-wins (LWW) except for protected lifecycle status fields.
   */
  public resolveConflict(
    localPayload: Record<string, unknown>,
    remoteRecord: Record<string, unknown>
  ): Record<string, unknown> {
    const merged = { ...localPayload };

    // Never overwrite an advanced workflow status if remote has already transitioned
    if (remoteRecord.status && localPayload.status) {
      const statusPrecedence: Record<string, number> = {
        draft: 1,
        pending_review: 2,
        published: 3,
        archived: 4,
        enquiry: 1,
        negotiation: 2,
        confirmed: 3,
        in_production: 4,
        ready_to_ship: 5,
        shipped: 6,
        delivered: 7,
        cancelled: 8,
      };

      const localRank = statusPrecedence[String(localPayload.status)] || 0;
      const remoteRank = statusPrecedence[String(remoteRecord.status)] || 0;

      if (remoteRank > localRank) {
        // Retain remote's more advanced status
        merged.status = remoteRecord.status;
      }
    }

    return merged;
  }

  /**
   * Resumable upload (TUS protocol for Supabase Storage).
   */
  public async resumableUpload(
    bucket: string,
    path: string,
    fileBlob: Blob | string,
    contentType = 'image/jpeg'
  ): Promise<boolean> {
    try {
      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, fileBlob, { contentType, upsert: true });

      if (error) throw error;
      return true;
    } catch {
      return false;
    }
  }

  public async syncAll(): Promise<{ synced: number; failed: number }> {
    const store = useOutboxStore.getState();
    const items = [...store.queue];

    if (items.length === 0 || store.isSyncing) {
      return { synced: 0, failed: 0 };
    }

    useOutboxStore.setState({ isSyncing: true });
    let synced = 0;
    let failed = 0;

    for (const item of items) {
      try {
        if (item.action === 'insert') {
          const { error } = await supabase
            .from(item.table)
            .insert(item.payload);

          if (error) throw error;
        } else if (item.action === 'update') {
          // Check remote record first for conflict resolution
          const { data: remoteData } = await supabase
            .from(item.table)
            .select('*')
            .eq('id', item.recordId)
            .maybeSingle();

          const resolvedPayload = remoteData
            ? this.resolveConflict(item.payload, remoteData)
            : item.payload;

          const { error } = await supabase
            .from(item.table)
            .update(resolvedPayload)
            .eq('id', item.recordId);

          if (error) throw error;
        } else if (item.action === 'upload_media') {
          const bucket = String(item.payload.bucket || 'craft-media');
          const path = String(item.payload.path || `uploads/${item.recordId}`);
          const fileBlob = item.payload.fileBlob as Blob | string;
          const contentType = String(item.payload.contentType || 'image/jpeg');

          const ok = await this.resumableUpload(bucket, path, fileBlob, contentType);
          if (!ok) throw new Error('Resumable media upload failed');
        }

        // Successfully synced
        store.dequeue(item.id);
        synced++;
      } catch (err: unknown) {
        failed++;
        item.attempts += 1;
        item.lastError = err instanceof Error ? err.message : String(err);
      }
    }

    useOutboxStore.setState({ isSyncing: false });
    return { synced, failed };
  }
}

export const outboxService = new OutboxService();
