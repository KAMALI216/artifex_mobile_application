import {
  cleanStoragePath,
  getStoragePublicUrl,
  getStorageSignedUrl,
  getCachedSignedUrl,
  isMissingObject,
  markObjectAsMissing,
  clearMissingObjectsCache,
  clearSignedUrlCache,
  isKnownMissingOriginal,
  resolveProductImages,
  resolveProductImagesAsync,
} from '../src/services/storageImageResolver';
import {
  sanitizeRealtimeTopic,
  getArtisanOrdersTopic,
  getBuyerOrdersTopic,
  createSafeRealtimeSubscription,
  subscribeToArtisanOrders,
  subscribeToBuyerOrders,
  cleanupAllRealtimeSubscriptions,
  getActiveSubscriptionCount,
  getRealtimeChannelStatus,
} from '../src/services/realtimeLifecycle';
import { supabase } from '../src/services/supabase';

// Mock Supabase client
jest.mock('../src/services/supabase', () => {
  const channels: any[] = [];

  const mockStorageFrom = jest.fn().mockImplementation((bucket: string) => ({
    getPublicUrl: jest.fn().mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://mock.supabase.co/storage/v1/object/public/${bucket}/${encodeURIComponent(path)}`,
      },
    })),
    createSignedUrl: jest.fn().mockImplementation((path: string, expiry: number) => {
      // Simulate Object not found for Dhokra test items
      if (path.includes('Dhokra') || path.includes('missing-test-item')) {
        return Promise.resolve({
          data: null,
          error: { message: 'Object not found' },
        });
      }
      return Promise.resolve({
        data: {
          signedUrl: `https://mock.supabase.co/storage/v1/object/sign/${bucket}/${encodeURIComponent(path)}?token=mock_valid_token`,
        },
        error: null,
      });
    }),
  }));

  const mockChannel = jest.fn().mockImplementation((topic: string) => {
    let isSubscribed = false;
    const listeners: any[] = [];

    const chan: any = {
      topic: topic.startsWith('realtime:') ? topic : `realtime:${topic}`,
      state: 'closed',
      listeners,
      _isSubscribed: () => isSubscribed,
      on: jest.fn().mockImplementation((type: string, filter: any, callback: any) => {
        if (isSubscribed) {
          throw new Error(`cannot add '${type}' callbacks for ${chan.topic} after 'subscribe()'`);
        }
        listeners.push({ type, filter, callback });
        return chan;
      }),
      subscribe: jest.fn().mockImplementation((cb?: (status: string, err?: any) => void) => {
        isSubscribed = true;
        chan.state = 'joined';
        if (cb) {
          cb('SUBSCRIBED');
        }
        return chan;
      }),
      triggerEvent: (payload: any) => {
        listeners.forEach((l) => l.callback(payload));
      },
    };
    channels.push(chan);
    return chan;
  });

  const mockGetChannels = jest.fn().mockImplementation(() => [...channels]);
  const mockRemoveChannel = jest.fn().mockImplementation((channel: any) => {
    const idx = channels.indexOf(channel);
    if (idx !== -1) {
      channels.splice(idx, 1);
    }
    return Promise.resolve('ok');
  });

  return {
    supabase: {
      storage: {
        from: mockStorageFrom,
      },
      channel: mockChannel,
      getChannels: mockGetChannels,
      removeChannel: mockRemoveChannel,
    },
  };
});

describe('ARTIFEX: Storage Object Not Found & Realtime Lifecycle Fixes', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    clearMissingObjectsCache();
    clearSignedUrlCache();
    await cleanupAllRealtimeSubscriptions();
  });

  describe('ISSUE 1: Supabase Storage Object Not Found & Negative Caching', () => {
    it('normalizes storage path and strips redundant bucket prefixes', () => {
      expect(cleanStoragePath('product-originals/Dhokra Tribal Horse Figurine.jpg')).toBe(
        'Dhokra Tribal Horse Figurine.jpg'
      );
      expect(cleanStoragePath('/product-thumbs/terracotta_diya.png')).toBe('terracotta_diya.png');
      expect(cleanStoragePath('avatars/user123.jpg')).toBe('user123.jpg');
      expect(cleanStoragePath('  simple_path.jpg  ')).toBe('simple_path.jpg');
    });

    it('enforces private bucket security: never exposes missing product-originals objects', async () => {
      const signedUrl = await getStorageSignedUrl('product-originals', 'Dhokra Tribal Horse Figurine.jpg');
      expect(signedUrl).toBeUndefined();

      // Public buckets still return public URLs
      const thumbPublic = getStoragePublicUrl('product-thumbs', 'clay_pot.jpg');
      expect(thumbPublic).toBeDefined();
      expect(thumbPublic).toContain('/product-thumbs/');
    });

    it('identifies known missing Dhokra legacy original filenames', () => {
      expect(isKnownMissingOriginal('Dhokra Tribal Horse Figurine.jpg')).toBe(true);
      expect(isKnownMissingOriginal('product-originals/Dhokra Tribal Couple Sculpture.jpg')).toBe(true);
      expect(isKnownMissingOriginal('Dhokra Decorative Diya.jpg')).toBe(true);
      expect(isKnownMissingOriginal('Dhokra Tribal Bell.jpg')).toBe(true);
      expect(isKnownMissingOriginal('valid_handwoven_saree.jpg')).toBe(false);
    });

    it('detects missing object via isMissingObject for known missing items', () => {
      expect(isMissingObject('product-originals', 'Dhokra Tribal Horse Figurine.jpg')).toBe(true);
      expect(isMissingObject('product-originals', 'random_valid_craft.jpg')).toBe(false);
    });

    it('negatively caches missing objects and logs warning AT MOST ONCE', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      const missingPath = 'missing-test-item-fig.jpg';

      // First call: triggers storageApi.createSignedUrl and detects "Object not found"
      const url1 = await getStorageSignedUrl('product-originals', missingPath);
      expect(url1).toBeUndefined();
      expect(isMissingObject('product-originals', missingPath)).toBe(true);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0][0]).toContain('[storageImageResolver] Failed to create signed URL');

      const storageApiMock = supabase.storage.from('product-originals');
      const createSignedUrlCallCount = (storageApiMock.createSignedUrl as jest.Mock).mock.calls.length;

      // Second call: must hit negative cache and NOT call createSignedUrl again
      const url2 = await getStorageSignedUrl('product-originals', missingPath);
      expect(url2).toBeUndefined();
      expect((storageApiMock.createSignedUrl as jest.Mock).mock.calls.length).toBe(createSignedUrlCallCount);

      // Warning should NOT have been logged a second time
      expect(warnSpy).toHaveBeenCalledTimes(1);

      // Synchronous getCachedSignedUrl should also return undefined immediately without triggering background fetch
      const syncUrl = getCachedSignedUrl('product-originals', missingPath);
      expect(syncUrl).toBeUndefined();
      expect((storageApiMock.createSignedUrl as jest.Mock).mock.calls.length).toBe(createSignedUrlCallCount);

      warnSpy.mockRestore();
    });

    it('resolveProductImages gracefully handles missing originals without blocking or crashing', () => {
      const imgRecord = {
        id: 'img-dhokra-1',
        product_id: 'prod-dhokra-1',
        original_path: 'Dhokra Tribal Horse Figurine.jpg',
        thumb_path: null,
        enhanced_path: null,
        is_primary: true,
      };

      const resolved = resolveProductImages(imgRecord);
      expect(resolved).toBeDefined();
      expect(resolved.originalUrl).toBeUndefined();
      expect(resolved.primaryDisplayUrl).toBeUndefined();
      expect(resolved.isMissingOriginal).toBe(true);
    });

    it('resolveProductImages prioritizes available enhanced or thumbnail URLs when original is missing', () => {
      const imgRecordWithEnhanced = {
        id: 'img-dhokra-2',
        product_id: 'prod-dhokra-2',
        original_path: 'Dhokra Tribal Couple Sculpture.jpg',
        thumb_path: 'dhokra_thumb.png',
        enhanced_path: 'dhokra_enhanced.jpg',
        is_primary: true,
      };

      const resolved = resolveProductImages(imgRecordWithEnhanced);
      expect(resolved.enhancedUrl).toContain('/product-enhanced/');
      expect(resolved.thumbnailUrl).toContain('/product-thumbs/');
      expect(resolved.primaryDisplayUrl).toBe(resolved.thumbnailUrl);
    });

    it('asynchronously resolves valid originals with signed URLs while properly handling missing ones', async () => {
      const validRecord = {
        id: 'img-valid-1',
        product_id: 'prod-valid-1',
        original_path: 'valid_terracotta_pot.jpg',
        thumb_path: 'valid_pot_thumb.jpg',
        is_primary: true,
      };

      const resolved = await resolveProductImagesAsync(validRecord);
      expect(resolved.originalUrl).toContain('/product-originals/valid_terracotta_pot.jpg');
      expect(resolved.originalUrl).toContain('token=mock_valid_token');
      expect(resolved.isMissingOriginal).toBe(false);
    });
  });

  describe('ISSUE 2: Supabase Realtime Lifecycle & Stable Subscription Architecture', () => {
    it('sanitizes realtime topics by removing leading realtime: prefixes', () => {
      expect(sanitizeRealtimeTopic('realtime:orders:artisan:123')).toBe('orders:artisan:123');
      expect(sanitizeRealtimeTopic('realtime:realtime:orders:artisan:123')).toBe('orders:artisan:123');
      expect(sanitizeRealtimeTopic('orders:buyer:456')).toBe('orders:buyer:456');
    });

    it('generates predictable stable topic names for artisan and buyer subscriptions', () => {
      expect(getArtisanOrdersTopic('artisan_abc')).toBe('orders:artisan:artisan_abc');
      expect(getBuyerOrdersTopic('buyer_xyz')).toBe('orders:buyer:buyer_xyz');
    });

    it('registers all postgres_changes listeners BEFORE calling subscribe()', () => {
      const orderChangeMock = jest.fn();

      const sub = createSafeRealtimeSubscription({
        topic: 'realtime:orders:artisan:user_test_1',
        changes: [
          {
            options: {
              event: '*',
              schema: 'public',
              table: 'orders',
              filter: 'artisan_id=eq.user_test_1',
            },
            callback: orderChangeMock,
          },
        ],
      });

      expect(sub.channel).toBeDefined();
      expect(sub.channel.on).toHaveBeenCalledWith(
        'postgres_changes',
        expect.objectContaining({ table: 'orders', filter: 'artisan_id=eq.user_test_1' }),
        expect.any(Function)
      );
      expect(sub.channel.subscribe).toHaveBeenCalled();
      expect(sub.channel.state).toBe('joined');
    });

    it('uses stable channel names and reuses channel across rerenders to prevent duplicate subscriptions', () => {
      const artisanId = 'artisan_stable_test_1';
      const onUpdate1 = jest.fn();
      const onUpdate2 = jest.fn();

      // First mount
      const sub1 = subscribeToArtisanOrders(artisanId, onUpdate1);
      expect(sub1.topic).toBe(`orders:artisan:${artisanId}`);
      expect(getActiveSubscriptionCount(sub1.topic)).toBe(1);

      // Re-render / second component subscriber on same stable topic
      const sub2 = subscribeToArtisanOrders(artisanId, onUpdate2);
      expect(sub2.topic).toBe(`orders:artisan:${artisanId}`);
      // Must reuse the exact same channel instance!
      expect(sub2.channel).toBe(sub1.channel);
      expect(getActiveSubscriptionCount(sub1.topic)).toBe(2);

      // Verify channel() was only invoked ONCE for this stable topic
      const matchingChannels = (supabase.channel as jest.Mock).mock.calls.filter(
        (args) => args[0] === `orders:artisan:${artisanId}`
      );
      expect(matchingChannels.length).toBe(1);
    });

    it('artisan orders subscription listens to both orders and order_events tables', () => {
      const artisanId = 'artisan_dual_table_test';
      const onUpdate = jest.fn();

      const sub = subscribeToArtisanOrders(artisanId, onUpdate);
      const onCalls = (sub.channel.on as jest.Mock).mock.calls;

      // Check orders listener
      const ordersCall = onCalls.find((call) => call[1]?.table === 'orders');
      expect(ordersCall).toBeDefined();
      expect(ordersCall[1].filter).toBe(`artisan_id=eq.${artisanId}`);

      // Check order_events listener
      const eventsCall = onCalls.find((call) => call[1]?.table === 'order_events');
      expect(eventsCall).toBeDefined();
    });

    it('buyer orders subscription listens to both orders and order_events tables', () => {
      const buyerId = 'buyer_dual_table_test';
      const onUpdate = jest.fn();

      const sub = subscribeToBuyerOrders(buyerId, onUpdate);
      const onCalls = (sub.channel.on as jest.Mock).mock.calls;

      // Check orders listener
      const ordersCall = onCalls.find((call) => call[1]?.table === 'orders');
      expect(ordersCall).toBeDefined();
      expect(ordersCall[1].filter).toBe(`buyer_id=eq.${buyerId}`);

      // Check order_events listener
      const eventsCall = onCalls.find((call) => call[1]?.table === 'order_events');
      expect(eventsCall).toBeDefined();
    });

    it('notifies subscribers across all 6 order workflow status transitions', () => {
      const artisanId = 'artisan_workflow_test';
      const buyerId = 'buyer_workflow_test';
      const artisanCallback = jest.fn();
      const buyerCallback = jest.fn();

      const artisanSub = subscribeToArtisanOrders(artisanId, artisanCallback);
      const buyerSub = subscribeToBuyerOrders(buyerId, buyerCallback);

      // Six-stage workflow statuses:
      // Enquiry -> Confirmed -> In Production -> Ready to Ship -> Shipped -> Delivered
      const workflowStages = [
        'enquiry',
        'confirmed',
        'in_production',
        'ready_to_ship',
        'shipped',
        'delivered',
      ];

      workflowStages.forEach((stage) => {
        // Simulate Realtime event on orders table
        (artisanSub.channel as any).triggerEvent({
          eventType: 'UPDATE',
          new: { id: 'order-1', artisan_id: artisanId, buyer_id: buyerId, status: stage },
        });

        // Simulate Realtime event on order_events table
        (buyerSub.channel as any).triggerEvent({
          eventType: 'INSERT',
          new: { id: `event-${stage}`, order_id: 'order-1', status: stage },
        });
      });

      expect(artisanCallback).toHaveBeenCalled();
      expect(buyerCallback).toHaveBeenCalled();
    });

    it('safe unsubscribe decrements refCount and removes channel when count reaches zero', async () => {
      jest.useFakeTimers();

      const topic = 'orders:artisan:teardown_test';
      const sub = createSafeRealtimeSubscription({
        topic,
        changes: [{ options: { event: '*', schema: 'public', table: 'orders' }, callback: jest.fn() }],
      });

      expect(getActiveSubscriptionCount(topic)).toBe(1);

      await sub.unsubscribe();
      expect(getActiveSubscriptionCount(topic)).toBe(0);

      // Fast-forward teardown debounce timer
      jest.advanceTimersByTime(350);

      expect(supabase.removeChannel).toHaveBeenCalledWith(sub.channel);

      jest.useRealTimers();
    });

    it('never throws "cannot add callbacks after subscribe" error on repeated mounts', () => {
      expect(() => {
        // Simulate rapid mounting, re-rendering 5 times in a row with stable topic
        for (let i = 0; i < 5; i++) {
          createSafeRealtimeSubscription({
            topic: 'orders:artisan:stress_user',
            changes: [
              {
                options: { event: '*', schema: 'public', table: 'orders' },
                callback: jest.fn(),
              },
            ],
          });
        }
      }).not.toThrow();
    });

    it('gracefully handles CHANNEL_ERROR and TIMED_OUT without crashing', () => {
      const errorMock = jest.fn();
      const statusMock = jest.fn();

      const mockChannelWithError = jest.fn().mockImplementation((topic: string) => {
        const chan: any = {
          topic,
          state: 'closed',
          _isSubscribed: () => false,
          on: jest.fn().mockReturnThis(),
          subscribe: jest.fn().mockImplementation((cb: (status: string, err?: any) => void) => {
            cb('CHANNEL_ERROR', new Error('Connection refused'));
            return chan;
          }),
        };
        return chan;
      });

      const originalChannel = supabase.channel;
      (supabase as any).channel = mockChannelWithError;

      expect(() => {
        createSafeRealtimeSubscription({
          topic: 'orders:artisan:error_user_unique',
          changes: [{ options: { event: '*', schema: 'public', table: 'orders' }, callback: jest.fn() }],
          onStatus: statusMock,
          onError: errorMock,
        });
      }).not.toThrow();

      expect(statusMock).toHaveBeenCalledWith('CHANNEL_ERROR', expect.any(Error));
      expect(errorMock).toHaveBeenCalledWith(expect.any(Error));

      (supabase as any).channel = originalChannel;
    });

    it('verifies artisan and buyer orders screens use stable subscriptions without raw channel calls', () => {
      const fs = require('fs');
      const path = require('path');

      const artisanFile = fs.readFileSync(
        path.resolve(__dirname, '../app/(artisan)/orders.tsx'),
        'utf8'
      );
      const buyerFile = fs.readFileSync(
        path.resolve(__dirname, '../app/(buyer)/orders.tsx'),
        'utf8'
      );

      // Verify artisan screen imports and uses subscribeToArtisanOrders
      expect(artisanFile).toContain('subscribeToArtisanOrders');
      expect(artisanFile).not.toContain('realtime:realtime:orders:artisan');
      expect(artisanFile).not.toContain('.channel(`realtime:orders:artisan');

      // Verify buyer screen imports and uses subscribeToBuyerOrders
      expect(buyerFile).toContain('subscribeToBuyerOrders');
      expect(buyerFile).not.toContain('realtime:realtime:orders:buyer');
      expect(buyerFile).not.toContain('.channel(`realtime:orders:buyer');
    });
  });
});
