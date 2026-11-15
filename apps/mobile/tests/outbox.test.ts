jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(null),
}));

jest.mock('../src/services/supabase', () => ({
  supabase: {
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      insert: jest.fn().mockResolvedValue({ error: null }),
      update: jest.fn().mockResolvedValue({ error: null }),
    }),
    storage: {
      from: jest.fn().mockReturnValue({
        upload: jest.fn().mockResolvedValue({ error: null }),
      }),
    },
  },
}));

import { useOutboxStore, outboxService } from '../src/services/outbox';

describe('Offline Outbox Queue & Conflict Resolution', () => {
  beforeEach(() => {
    useOutboxStore.getState().clearQueue();
  });

  it('should enqueue items and assign IDs and timestamps', () => {
    const item = useOutboxStore.getState().enqueue({
      table: 'products',
      recordId: 'draft-101',
      action: 'insert',
      payload: { title: 'Terracotta Lamp', price: 850 },
    });

    expect(item.id).toBeDefined();
    expect(item.createdAt).toBeDefined();
    expect(item.attempts).toBe(0);

    const queue = useOutboxStore.getState().queue;
    expect(queue).toHaveLength(1);
    expect(queue[0].recordId).toBe('draft-101');
  });

  it('should deduplicate multiple consecutive updates to the exact same record', () => {
    useOutboxStore.getState().enqueue({
      table: 'profiles',
      recordId: 'user-001',
      action: 'update',
      payload: { full_name: 'Name V1' },
    });

    useOutboxStore.getState().enqueue({
      table: 'profiles',
      recordId: 'user-001',
      action: 'update',
      payload: { full_name: 'Name V2' },
    });

    const queue = useOutboxStore.getState().queue;
    expect(queue).toHaveLength(1);
    expect(queue[0].payload.full_name).toBe('Name V2');
  });

  it('should dequeue successfully processed items', () => {
    const item = useOutboxStore.getState().enqueue({
      table: 'orders',
      recordId: 'ord-1',
      action: 'update',
      payload: { status: 'shipped' },
    });

    expect(useOutboxStore.getState().queue).toHaveLength(1);
    useOutboxStore.getState().dequeue(item.id);
    expect(useOutboxStore.getState().queue).toHaveLength(0);
  });

  describe('Conflict Resolution (LWW except Status fields)', () => {
    it('should overwrite regular fields using last-write-wins (LWW)', () => {
      const localPayload = {
        title: 'Locally Edited Title',
        price: 950,
      };

      const remoteRecord = {
        title: 'Original Title',
        price: 800,
        craft_cluster: 'Gorakhpur',
      };

      const resolved = outboxService.resolveConflict(localPayload, remoteRecord);
      expect(resolved.title).toBe('Locally Edited Title');
      expect(resolved.price).toBe(950);
    });

    it('should protect advanced workflow status from stale offline overwrites', () => {
      // Remote has already advanced to 'ready_to_ship' (rank 5)
      const remoteRecord = {
        id: 'ord-99',
        status: 'ready_to_ship',
      };

      // Stale offline device tries to revert/set status to 'in_production' (rank 4)
      const localPayload = {
        notes: 'Artisan finished firing clay',
        status: 'in_production',
      };

      const resolved = outboxService.resolveConflict(localPayload, remoteRecord);
      // Status must remain the more advanced remote status ('ready_to_ship')
      expect(resolved.status).toBe('ready_to_ship');
      // But regular local fields are preserved
      expect(resolved.notes).toBe('Artisan finished firing clay');
    });

    it('should allow forward advancement of status if local is higher rank', () => {
      // Remote is at 'in_production' (rank 4)
      const remoteRecord = {
        id: 'ord-99',
        status: 'in_production',
      };

      // Offline artisan finishes and marks 'ready_to_ship' (rank 5)
      const localPayload = {
        status: 'ready_to_ship',
      };

      const resolved = outboxService.resolveConflict(localPayload, remoteRecord);
      expect(resolved.status).toBe('ready_to_ship');
    });
  });
});
