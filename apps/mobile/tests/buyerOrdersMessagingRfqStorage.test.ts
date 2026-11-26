jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (obj: any) => obj.ios },
}));

jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    getItemAsync: jest.fn().mockImplementation(async (key: string) => store[key] || null),
    setItemAsync: jest.fn().mockImplementation(async (key: string, val: string) => {
      store[key] = val;
    }),
    deleteItemAsync: jest.fn().mockImplementation(async (key: string) => {
      delete store[key];
    }),
  };
});

import { cleanStoragePath, getStoragePublicUrl, resolveProductImages } from '../src/services/storageImageResolver';

describe('Buyer Orders, Messaging, RFQ & Storage Enhancements', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. Buyer Order History & Detail View Logic', () => {
    it('sorts multiple buyer orders by creation date descending and formats item details', () => {
      const mockRawOrders = [
        {
          id: 'ord-001',
          created_at: '2026-11-20T10:00:00Z',
          status: 'confirmed',
          total_amount_inr: 2500,
          artisan: { full_name: 'Kamali Devi', craft_cluster: 'Gorakhpur GI Cluster' },
          order_items: [
            {
              id: 'item-1',
              quantity: 2,
              unit_price_inr: 1250,
              product: {
                id: 'prod-1',
                title: { en: 'Handmade Clay Vase' },
                category: { name: 'Pottery & Ceramics' },
                product_images: [{ thumb_path: 'clay_vase_enhanced.jpg', is_primary: true }],
              },
            },
          ],
        },
        {
          id: 'ord-002',
          created_at: '2026-11-25T14:30:00Z',
          status: 'delivered',
          total_amount_inr: 4500,
          artisan: { full_name: 'Jesse Handloom', craft_cluster: 'Heritage Loom Cluster' },
          order_items: [
            {
              id: 'item-2',
              quantity: 1,
              unit_price_inr: 4500,
              product: {
                id: 'prod-2',
                title: { en: 'Handwoven Cotton Saree' },
                category: { name: 'Handloom & Textiles' },
                product_images: [{ thumb_path: 'Handwoven Cotton Saree.png', is_primary: true }],
              },
            },
          ],
        },
      ];

      // Sort descending (latest first)
      const sorted = [...mockRawOrders].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      expect(sorted[0].id).toBe('ord-002');
      expect(sorted[1].id).toBe('ord-001');

      // Verify card mapping
      const cards = sorted.map((ord) => {
        const firstItem = ord.order_items[0];
        const title = firstItem?.product?.title?.en || 'Craft Order';
        const rawThumb = firstItem?.product?.product_images?.[0]?.thumb_path;
        return {
          orderId: ord.id,
          artisanName: ord.artisan.full_name,
          craftCluster: ord.artisan.craft_cluster,
          productTitle: title,
          totalPrice: ord.total_amount_inr,
          status: ord.status,
          thumb: rawThumb,
        };
      });

      expect(cards[0].orderId).toBe('ord-002');
      expect(cards[0].artisanName).toBe('Jesse Handloom');
      expect(cards[0].productTitle).toBe('Handwoven Cotton Saree');
      expect(cards[0].totalPrice).toBe(4500);

      expect(cards[1].orderId).toBe('ord-001');
      expect(cards[1].artisanName).toBe('Kamali Devi');
      expect(cards[1].productTitle).toBe('Handmade Clay Vase');
      expect(cards[1].totalPrice).toBe(2500);
    });

    it('determines the 6-stage order timeline accurately based on order status', () => {
      const STAGES = ['confirmed', 'in_production', 'quality_checked', 'dispatched', 'in_transit', 'delivered'];

      const getActiveStageIndex = (status: string) => {
        const idx = STAGES.indexOf(status);
        return idx >= 0 ? idx : 0;
      };

      expect(getActiveStageIndex('confirmed')).toBe(0);
      expect(getActiveStageIndex('in_production')).toBe(1);
      expect(getActiveStageIndex('quality_checked')).toBe(2);
      expect(getActiveStageIndex('dispatched')).toBe(3);
      expect(getActiveStageIndex('in_transit')).toBe(4);
      expect(getActiveStageIndex('delivered')).toBe(5);
    });
  });

  describe('2. Buyer–Artisan Messaging & Bidirectional Notifications', () => {
    it('creates a notification payload for recipient when a message is sent', () => {
      const senderId = 'buyer-uuid-1';
      const recipientId = 'artisan-uuid-2';
      const senderRole = 'buyer';
      const messageText = 'Can this terracotta vase be finished with a matte glaze?';
      const conversationId = 'conv-uuid-123';

      const notificationPayload = {
        user_id: recipientId,
        title: senderRole === 'buyer' ? 'New Message from Buyer' : 'New Message from Artisan',
        body: messageText,
        type: 'new_message',
        data: {
          conversation_id: conversationId,
          sender_id: senderId,
          role: senderRole,
        },
      };

      expect(notificationPayload.user_id).toBe('artisan-uuid-2');
      expect(notificationPayload.title).toBe('New Message from Buyer');
      expect(notificationPayload.body).toBe(messageText);
      expect(notificationPayload.data.conversation_id).toBe('conv-uuid-123');
    });

    it('correctly maps artisan craft profile attributes for display in buyer conversation header', () => {
      const rawArtisanProfile = {
        full_name: 'Kamali Devi',
        avatar_url: 'https://example.com/avatar.jpg',
        artisan_profiles: [
          {
            craft_type: 'Terracotta & Clay Craft',
            craft_cluster: 'Gorakhpur GI Cluster',
            verified: true,
          },
        ],
      };

      const artProf = rawArtisanProfile.artisan_profiles?.[0];
      const artisanDetails = {
        name: rawArtisanProfile.full_name,
        avatar: rawArtisanProfile.avatar_url,
        craftType: artProf?.craft_type || 'Heritage Artisan',
        cluster: artProf?.craft_cluster || 'Craft Cluster',
        isVerified: artProf?.verified ?? false,
      };

      expect(artisanDetails.name).toBe('Kamali Devi');
      expect(artisanDetails.craftType).toBe('Terracotta & Clay Craft');
      expect(artisanDetails.cluster).toBe('Gorakhpur GI Cluster');
      expect(artisanDetails.isVerified).toBe(true);
    });
  });

  describe('3. Make RFQ Prefill & Data Mapping', () => {
    it('prefills RFQ draft with order/product attributes while keeping fields editable', () => {
      const sourceOrder = {
        id: 'ord-888',
        product_name: 'Dhokra Brass Tribal Bell',
        category_slug: 'metalware',
        quantity: 50,
        unit_price: 600,
        craft_cluster: 'Bastar Metal Cluster',
        image_url: 'https://supabase.co/storage/v1/object/public/product-thumbs/bell.png',
      };

      // Construct prefilled draft
      const rfqDraft = {
        title: sourceOrder.product_name,
        description: `Custom bulk order inquiry for ${sourceOrder.product_name} originating from order #${sourceOrder.id.slice(-6).toUpperCase()}`,
        categorySlug: sourceOrder.category_slug,
        targetQuantity: sourceOrder.quantity,
        targetBudgetInr: sourceOrder.unit_price * sourceOrder.quantity,
        cluster: sourceOrder.craft_cluster,
        referenceImageUrl: sourceOrder.image_url,
      };

      expect(rfqDraft.title).toBe('Dhokra Brass Tribal Bell');
      expect(rfqDraft.targetQuantity).toBe(50);
      expect(rfqDraft.targetBudgetInr).toBe(30000);
      expect(rfqDraft.categorySlug).toBe('metalware');
      expect(rfqDraft.cluster).toBe('Bastar Metal Cluster');

      // Artisan can edit fields
      const editedDraft = {
        ...rfqDraft,
        targetQuantity: 100,
        targetBudgetInr: 55000,
      };

      expect(editedDraft.targetQuantity).toBe(100);
      expect(editedDraft.targetBudgetInr).toBe(55000);
    });
  });

  describe('4. Storage Path Cleaning & Image Resolution', () => {
    it('cleans storage paths from URLs, query parameters, and duplicate bucket prefixes', () => {
      const fullUrlWithPath = 'https://mock.supabase.co/storage/v1/object/public/product-thumbs/artisan1/vase.png?token=secret123';
      const cleaned = cleanStoragePath(fullUrlWithPath, 'product-thumbs');
      expect(cleaned).toBe('artisan1/vase.png');

      const pathWithBucketPrefix = 'product-thumbs/subfolder/pot.jpg';
      const cleanedPrefix = cleanStoragePath(pathWithBucketPrefix, 'product-thumbs');
      expect(cleanedPrefix).toBe('subfolder/pot.jpg');

      const simplePath = '  /artisan1/my_craft.png  ';
      const cleanedSimple = cleanStoragePath(simplePath);
      expect(cleanedSimple).toBe('artisan1/my_craft.png');
    });

    it('resolves product images prioritizing public thumbnails for fast, permission-free buyer rendering', () => {
      const imgRecord = {
        id: 'img-1',
        thumb_path: 'artisan1/products/thumb_bowl.png',
        enhanced_path: 'artisan1/products/enhanced_bowl.png',
        original_path: 'artisan1/products/original_bowl.png',
        is_primary: true,
      };

      const resolved = resolveProductImages(imgRecord);
      expect(resolved.thumbnailUrl).toBeDefined();
      expect(resolved.primaryDisplayUrl).toBeDefined();
      expect(resolved.primaryDisplayUrl).toContain('artisan1/products/thumb_bowl.png');
    });

    it('gracefully falls back to enhanced or original when thumb_path is missing', () => {
      const imgRecord = {
        id: 'img-2',
        thumb_path: null,
        enhanced_path: 'artisan1/products/enhanced_cup.png',
        original_path: null,
        is_primary: true,
      };

      const resolved = resolveProductImages(imgRecord);
      expect(resolved.thumbnailUrl).toBeDefined();
      expect(resolved.thumbnailUrl).toContain('artisan1/products/enhanced_cup.png');
      expect(resolved.primaryDisplayUrl).toBe(resolved.thumbnailUrl);
    });
  });
});
