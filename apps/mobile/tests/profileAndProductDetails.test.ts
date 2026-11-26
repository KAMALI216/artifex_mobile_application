import { catalogSupabaseService, KAMALI_ARTISAN_ID } from '../src/services/catalogSupabase';
import { useAuthStore } from '../src/stores/authStore';
import { supabase } from '../src/services/supabase';

// Mock dependencies
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(null),
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockResolvedValue({ isConnected: true, isInternetReachable: true, type: 'wifi' }),
  addEventListener: jest.fn().mockReturnValue(jest.fn()),
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('../src/services/supabase', () => {
  const mockStorageFrom = jest.fn().mockImplementation((bucket: string) => ({
    getPublicUrl: jest.fn().mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://mock.supabase.co/storage/v1/object/public/${bucket}/${path}`,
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
      auth: {
        getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
        signInWithPassword: jest.fn(),
        signUp: jest.fn(),
        signOut: jest.fn(),
      },
    },
  };
});

describe('Feature 1: Profile Management & Persistence in Supabase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      role: null,
      selectedLanguage: 'en',
      isLoading: false,
      isAuthenticated: false,
    });
  });

  it('saves onboarding profile details including craft_type and craft_cluster into Supabase', async () => {
    const mockUpdateEq = jest.fn().mockResolvedValue({ error: null });
    const mockUpdate = jest.fn().mockReturnValue({ eq: mockUpdateEq });
    const mockUpsert = jest.fn().mockResolvedValue({ error: null });

    (supabase.from as jest.Mock).mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          update: mockUpdate,
          upsert: mockUpsert,
        };
      }
      if (table === 'artisan_profiles') {
        return {
          upsert: mockUpsert,
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: null, error: null }),
      };
    });

    const testUserId = '2ddb8831-74ca-4791-9000-465ad36b26e2';
    useAuthStore.setState({
      user: { id: testUserId, email: 'kamali@artifex.in' } as any,
      profile: {
        id: testUserId,
        role: 'artisan',
        full_name: 'Kamali',
        preferred_language: 'en',
        onboarding_done: false,
        analytics_opt_out: false,
      },
      role: 'artisan',
    });

    await useAuthStore.getState().completeOnboarding({
      full_name: 'Kamali Devi',
      craft_type: 'Pottery & Ceramics',
      craft_cluster: 'Salem, TamilNadu',
      state: 'TamilNadu',
      district: 'Salem',
      analytics_opt_out: true,
    });

    const updatedState = useAuthStore.getState();
    expect(updatedState.profile?.onboarding_done).toBe(true);
    expect(updatedState.profile?.full_name).toBe('Kamali Devi');
    expect(updatedState.profile?.craft_type).toBe('Pottery & Ceramics');
    expect(updatedState.profile?.craft_cluster).toBe('Salem, TamilNadu');
    expect(mockUpsert).toHaveBeenCalled();
  });

  it('allows user to edit profile and persists updates via updateProfile', async () => {
    const mockUpdateEq = jest.fn().mockResolvedValue({ error: null });
    const mockUpdate = jest.fn().mockReturnValue({ eq: mockUpdateEq });
    const mockUpsert = jest.fn().mockResolvedValue({ error: null });

    (supabase.from as jest.Mock).mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          update: mockUpdate,
        };
      }
      if (table === 'artisan_profiles') {
        return {
          upsert: mockUpsert,
        };
      }
      return {};
    });

    const testUserId = '2ddb8831-74ca-4791-9000-465ad36b26e2';
    useAuthStore.setState({
      user: { id: testUserId } as any,
      profile: {
        id: testUserId,
        role: 'artisan',
        full_name: 'Kamali Devi',
        craft_type: 'Pottery',
        craft_cluster: 'Salem, Tamil Nadu',
        preferred_language: 'en',
        onboarding_done: true,
        analytics_opt_out: false,
      },
      role: 'artisan',
    });

    const res = await useAuthStore.getState().updateProfile({
      full_name: 'Master Artisan Kamali Devi',
      craft_type: 'Traditional Terracotta Pottery',
      craft_cluster: 'Salem GI Cluster, Tamil Nadu',
      years_experience: 20,
    });

    expect(res.success).toBe(true);
    const updatedState = useAuthStore.getState();
    expect(updatedState.profile?.full_name).toBe('Master Artisan Kamali Devi');
    expect(updatedState.profile?.craft_type).toBe('Traditional Terracotta Pottery');
    expect(updatedState.profile?.years_experience).toBe(20);
    expect(mockUpdate).toHaveBeenCalled();
    expect(mockUpdateEq).toHaveBeenCalledWith('id', testUserId);
    expect(mockUpsert).toHaveBeenCalled();
  });
});

describe('Feature 2: Dynamic Product Details Retrieval', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches complete dynamic product details from Supabase using product ID', async () => {
    const mockProductId = '40000000-0000-0000-0000-000000000001';
    const mockRow = {
      id: mockProductId,
      artisan_id: KAMALI_ARTISAN_ID,
      category_id: 'cat-001',
      status: 'published',
      title: { en: 'Handmade Clay Vase', ta: 'கைவினை களிமண் பூச்சாடி' },
      description: { en: 'Authentic wheel-thrown terracotta clay vase with glazed interior.' },
      craft_story: { en: 'Handcrafted using traditional Gorakhpur pottery techniques.' },
      tags: ['Terracotta', 'Clay', 'Pottery'],
      attributes: {
        material: 'Natural Riverbed Clay',
        size: '12 x 6 inches',
        weight_g: 850,
        colour: 'Terracotta Red',
        technique: 'Wheel-Thrown & Pit-Fired',
        use: 'Home Decor',
      },
      price_inr: 850.0,
      moq: 5,
      stock_qty: 45,
      lead_time_days: 7,
      source_language: 'en',
      category: { id: 'cat-001', name: 'Terracotta & Clay Craft', slug: 'pottery' },
      product_images: [
        {
          id: 'img-1',
          product_id: mockProductId,
          thumb_path: 'clay_vase_enhanced.jpg',
          original_path: 'raw.jpg',
          enhanced_path: 'enhanced.jpg',
          is_primary: true,
          position: 0,
        },
      ],
    };

    (supabase.from as jest.Mock).mockImplementation((table: string) => {
      if (table === 'products') {
        return {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({ data: mockRow, error: null }),
        };
      }
      if (table === 'public_artisan_cards') {
        return {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          maybeSingle: jest.fn().mockResolvedValue({
            data: {
              artisan_name: 'Kamali Devi',
              craft_cluster: 'Gorakhpur GI Cluster',
              state: 'Uttar Pradesh',
              district: 'Gorakhpur',
              rating_avg: 4.92,
              rating_count: 87,
              verified: true,
            },
            error: null,
          }),
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      };
    });

    const details = await catalogSupabaseService.fetchProductDetails(mockProductId);

    expect(details).not.toBeNull();
    expect(details?.id).toBe(mockProductId);
    expect(details?.title).toBe('Handmade Clay Vase');
    expect(details?.title_ta).toBe('கைவினை களிமண் பூச்சாடி');
    expect(details?.price).toBe(850.0);
    expect(details?.moq).toBe(5);
    expect(details?.stock_qty).toBe(45);
    expect(details?.lead_time_days).toBe(7);
    expect(details?.attributes.material).toBe('Natural Riverbed Clay');
    expect(details?.attributes.technique).toBe('Wheel-Thrown & Pit-Fired');
    expect(details?.attributes.size).toBe('12 x 6 inches');
    expect(details?.attributes.weight_g).toBe(850);
    expect(details?.artisan_name).toBe('Kamali Devi');
    expect(details?.artisan_cluster).toBe('Gorakhpur GI Cluster');
    expect(details?.images.length).toBe(1);
    expect(details?.images[0].thumb_url).toContain('clay_vase_enhanced.jpg');
    expect(details?.images[0].original_url).toContain('product-originals/raw.jpg');
    expect(details?.gi_certified).toBe(true);
  });
});
