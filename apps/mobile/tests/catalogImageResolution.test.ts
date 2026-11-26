import { catalogSupabaseService, KAMALI_ARTISAN_ID, JESSE_ARTISAN_ID } from '../src/services/catalogSupabase';
import { supabase } from '../src/services/supabase';

// Mock supabase client
jest.mock('../src/services/supabase', () => {
  const mockStorageFrom = jest.fn().mockImplementation((bucket: string) => ({
    getPublicUrl: jest.fn().mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://mock.supabase.co/storage/v1/object/public/${bucket}/${encodeURIComponent(path).replace(/%2F/g, '/')}`,
      },
    })),
  }));

  const mockFrom = jest.fn();

  return {
    supabase: {
      from: mockFrom,
      storage: {
        from: mockStorageFrom,
      },
    },
  };
});

describe('Phase 3 - Product Images & Thumbnails Resolution', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prioritizes thumb_path from product-thumbs over enhanced_path and original_path', async () => {
    const mockProducts = [
      {
        id: 'prod-001',
        artisan_id: KAMALI_ARTISAN_ID,
        status: 'published',
        title: { en: 'Handcrafted Ceramic Dinner Set' },
        description: { en: 'Handmade dinner set.' },
        price_inr: 2500,
        stock_qty: 10,
        category: { name: 'Pottery & Ceramics', slug: 'pottery' },
        product_images: [
          {
            id: 'img-001',
            product_id: 'prod-001',
            thumb_path: 'Ceramic Dinner Set.png',
            enhanced_path: 'nonexistent/path/enhanced.jpg',
            original_path: 'nonexistent/path/raw.jpg',
            is_primary: true,
          },
        ],
      },
    ];

    const mockOrder = jest.fn().mockResolvedValue({ data: mockProducts, error: null });
    const mockEq = jest.fn().mockReturnValue({ order: mockOrder });
    const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
    (supabase.from as jest.Mock).mockReturnValue({ select: mockSelect });

    const products = await catalogSupabaseService.fetchArtisanProducts(KAMALI_ARTISAN_ID);

    expect(products).toHaveLength(1);
    const item = products[0];

    // Verify thumb_path is retained and prioritized
    expect(item.thumb_path).toBe('Ceramic Dinner Set.png');
    // Verify the URL was generated from 'product-thumbs' bucket and not 'product-enhanced'
    expect(item.image_url).toContain('/product-thumbs/Ceramic%20Dinner%20Set.png');
    expect(item.image_url).not.toContain('product-enhanced');
    expect(supabase.storage.from).toHaveBeenCalledWith('product-thumbs');
  });

  it('correctly fetches all 5 products for Kamali with their root-level thumbnail images', async () => {
    const kamaliProducts = [
      { id: 'k1', title: { en: 'Handmade Clay Vase' }, thumb: 'clay_vase_enhanced.jpg', price: 850 },
      { id: 'k2', title: { en: 'Terracotta Flower Pot' }, thumb: 'Terracotta Flower Pot.png', price: 450 },
      { id: 'k3', title: { en: 'Traditional Clay Water Pot' }, thumb: 'Traditional Clay Water Pot.png', price: 650 },
      { id: 'k4', title: { en: 'Handcrafted Ceramic Dinner Set' }, thumb: 'Ceramic Dinner Set.png', price: 2500 },
      { id: 'k5', title: { en: 'Decorative Terracotta Diya Set' }, thumb: 'Terracotta Diya Set..png', price: 350 },
    ];

    const mockData = kamaliProducts.map((p) => ({
      id: p.id,
      artisan_id: KAMALI_ARTISAN_ID,
      status: 'published',
      title: p.title,
      price_inr: p.price,
      stock_qty: 15,
      category: { slug: 'pottery', name: 'Pottery & Ceramics' },
      product_images: [{ thumb_path: p.thumb, is_primary: true }],
    }));

    const mockOrder = jest.fn().mockResolvedValue({ data: mockData, error: null });
    const mockEq = jest.fn().mockReturnValue({ order: mockOrder });
    const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
    (supabase.from as jest.Mock).mockReturnValue({ select: mockSelect });

    const items = await catalogSupabaseService.fetchArtisanProducts(KAMALI_ARTISAN_ID);

    expect(items).toHaveLength(5);
    items.forEach((item, index) => {
      expect(item.thumb_path).toBe(kamaliProducts[index].thumb);
      expect(item.image_url).toContain('/product-thumbs/');
      expect(item.cluster).toBe('Gorakhpur GI Cluster');
    });
  });

  it('correctly fetches all 5 products for Jesse with their root-level thumbnail images', async () => {
    const jesseProducts = [
      { id: 'j1', title: { en: 'Handwoven Cotton Saree' }, thumb: 'Handwoven Cotton Saree.png', price: 2800 },
      { id: 'j2', title: { en: 'Traditional Embroidered Bag' }, thumb: 'Embroidered Bag.png', price: 750 },
      { id: 'j3', title: { en: 'Handmade Cotton Cushion Cover' }, thumb: 'Cotton Cushion Cover.png', price: 450 },
      { id: 'j4', title: { en: 'Decorative Wall Hanging' }, thumb: 'Decorative Wall Hanging.png', price: 900 },
      { id: 'j5', title: { en: 'Handcrafted Table Runner' }, thumb: 'Handcrafted Table Runner.png', price: 650 },
    ];

    const mockData = jesseProducts.map((p) => ({
      id: p.id,
      artisan_id: JESSE_ARTISAN_ID,
      status: 'published',
      title: p.title,
      price_inr: p.price,
      stock_qty: 12,
      category: { slug: 'textiles', name: 'Handloom & Textiles' },
      product_images: [{ thumb_path: p.thumb, is_primary: true }],
    }));

    const mockOrder = jest.fn().mockResolvedValue({ data: mockData, error: null });
    const mockEq = jest.fn().mockReturnValue({ order: mockOrder });
    const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
    (supabase.from as jest.Mock).mockReturnValue({ select: mockSelect });

    const items = await catalogSupabaseService.fetchArtisanProducts(JESSE_ARTISAN_ID);

    expect(items).toHaveLength(5);
    items.forEach((item, index) => {
      expect(item.thumb_path).toBe(jesseProducts[index].thumb);
      expect(item.image_url).toContain('/product-thumbs/');
      expect(item.cluster).toBe('Heritage Loom Cluster');
    });
  });

  it('preserves existing product management operations', async () => {
    // 1. updateStock
    const mockEqStock = jest.fn().mockResolvedValue({ error: null });
    const mockUpdateStock = jest.fn().mockReturnValue({ eq: mockEqStock });
    (supabase.from as jest.Mock).mockReturnValueOnce({ update: mockUpdateStock });

    const stockResult = await catalogSupabaseService.updateStock('prod-1', 10);
    expect(stockResult).toBe(true);

    // 2. archiveProduct
    const mockEqArchive = jest.fn().mockResolvedValue({ error: null });
    const mockUpdateArchive = jest.fn().mockReturnValue({ eq: mockEqArchive });
    (supabase.from as jest.Mock).mockReturnValueOnce({ update: mockUpdateArchive });

    const archiveResult = await catalogSupabaseService.archiveProduct('prod-1');
    expect(archiveResult).toBe(true);

    // 3. deleteProduct
    const mockEqDelete = jest.fn().mockResolvedValue({ error: null });
    const mockDelete = jest.fn().mockReturnValue({ eq: mockEqDelete });
    (supabase.from as jest.Mock).mockReturnValueOnce({ delete: mockDelete });

    const deleteResult = await catalogSupabaseService.deleteProduct('prod-1');
    expect(deleteResult).toBe(true);
  });
});

