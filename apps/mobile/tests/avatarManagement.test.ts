import { avatarService } from '../src/services/avatarService';
import { useAuthStore, UserProfile } from '../src/stores/authStore';
import { supabase } from '../src/services/supabase';

// Mock dependencies
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  StyleSheet: { create: (styles: any) => styles },
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///mock/path/user_avatar_picked.jpg' }],
  }),
  launchCameraAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///mock/path/camera_avatar_captured.jpg' }],
  }),
  MediaTypeOptions: { Images: 'Images' },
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

// Mock global fetch for blob upload
(global as any).fetch = jest.fn().mockResolvedValue({
  blob: jest.fn().mockResolvedValue(new Blob(['mock_image_binary'], { type: 'image/jpeg', lastModified: Date.now() } as any)),
});

jest.mock('../src/services/supabase', () => {
  const mockStorageFrom = jest.fn().mockImplementation((bucket: string) => ({
    upload: jest.fn().mockResolvedValue({ data: { path: 'mock_uploaded.jpg' }, error: null }),
    getPublicUrl: jest.fn().mockImplementation((path: string) => ({
      data: {
        publicUrl: `https://uzkiumreylhopzhvwfdi.supabase.co/storage/v1/object/public/${bucket}/${path}`,
      },
    })),
    remove: jest.fn().mockResolvedValue({ data: [], error: null }),
  }));

  const mockFrom = jest.fn().mockImplementation((table: string) => {
    return {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({
        data: {
          id: '2ddb8831-74ca-4791-9000-465ad36b26e2',
          role: 'artisan',
          full_name: 'Kamali',
          avatar_url: null,
          preferred_language: 'en',
          onboarding_done: true,
          analytics_opt_out: false,
        },
        error: null,
      }),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      update: jest.fn().mockReturnThis(),
      upsert: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
  });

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

describe('Artifex - Task 9: Profile Avatar and Image Management', () => {
  const mockArtisanUserId = '2ddb8831-74ca-4791-9000-465ad36b26e2'; // Kamali
  const mockBuyerUserId = '1b3dfd1a-8c87-41de-a4bd-facfb482254c'; // Yasmin

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. Default Avatar & Monogram Logic', () => {
    it('generates single-letter monogram for single-word names', () => {
      const getMonogram = (name?: string | null) => {
        if (!name) return '';
        const trimmed = name.trim();
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return trimmed.substring(0, 1).toUpperCase();
      };

      expect(getMonogram('Kamali')).toBe('K');
      expect(getMonogram('Jesse')).toBe('J');
      expect(getMonogram('KAVYA')).toBe('K');
      expect(getMonogram('Sathya')).toBe('S');
      expect(getMonogram('Tharani')).toBe('T');
      expect(getMonogram('Julaiha')).toBe('J');
      expect(getMonogram('Yasmin')).toBe('Y');
      expect(getMonogram('Raja')).toBe('R');
      expect(getMonogram('Kumar')).toBe('K');
      expect(getMonogram('Prakash')).toBe('P');
    });

    it('generates two-letter monogram for multi-word names', () => {
      const getMonogram = (name?: string | null) => {
        if (!name) return '';
        const trimmed = name.trim();
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return trimmed.substring(0, 1).toUpperCase();
      };

      expect(getMonogram('Rameshwar Kumar')).toBe('RK');
      expect(getMonogram('Indus Heritage Stores')).toBe('IH');
    });
  });

  describe('2. Strict Restriction: Never use product images as avatars', () => {
    function isDisallowedProductImage(url?: string | null): boolean {
      if (!url) return false;
      const lower = url.toLowerCase();
      return (
        lower.includes('/products/') ||
        lower.includes('product-originals') ||
        lower.includes('product-enhanced') ||
        lower.includes('product-thumbs') ||
        lower.includes('product_images') ||
        lower.includes('thumb') ||
        lower.includes('/raw_') ||
        lower.includes('terracotta') ||
        lower.includes('pottery') ||
        lower.includes('saree') ||
        lower.includes('diya') ||
        lower.includes('woodcraft') ||
        lower.includes('brass') ||
        lower.includes('painting')
      );
    }

    it('rejects product images, craft photos, and thumbnails', () => {
      expect(isDisallowedProductImage('https://bucket/product-originals/123/products/raw_vase.jpg')).toBe(true);
      expect(isDisallowedProductImage('product-thumbs/pottery_123.jpg')).toBe(true);
      expect(isDisallowedProductImage('2ddb8831-74ca/products/raw_diya.png')).toBe(true);
      expect(isDisallowedProductImage('thumbnails/brass_elephant.jpg')).toBe(true);
      expect(isDisallowedProductImage('https://cdn.com/madhubani_painting.jpg')).toBe(true);
    });

    it('allows genuine avatar storage paths and profile URLs', () => {
      expect(isDisallowedProductImage('avatars/2ddb8831-74ca-4791-9000-465ad36b26e2/avatar_123.jpg')).toBe(false);
      expect(isDisallowedProductImage('https://uzkiumreylhopzhvwfdi.supabase.co/storage/v1/object/public/avatars/user_1.jpg')).toBe(false);
      expect(isDisallowedProductImage('file:///user/profile_photo.jpg')).toBe(false);
    });
  });

  describe('3. Avatar Picking & Uploading Flow', () => {
    it('picks photo from gallery via avatarService', async () => {
      const res = await avatarService.pickFromGallery();
      expect(res.canceled).toBe(false);
      expect(res.uri).toBe('file:///mock/path/user_avatar_picked.jpg');
    });

    it('captures photo from camera via avatarService', async () => {
      const res = await avatarService.takePhoto();
      expect(res.canceled).toBe(false);
      expect(res.uri).toBe('file:///mock/path/camera_avatar_captured.jpg');
    });

    it('uploads avatar to Supabase Storage avatars bucket and saves URL in profiles', async () => {
      useAuthStore.setState({
        user: { id: mockArtisanUserId, email: 'kamalimahendran0201@gmail.com' } as any,
        profile: {
          id: mockArtisanUserId,
          role: 'artisan',
          full_name: 'Kamali',
          preferred_language: 'en',
          onboarding_done: true,
          analytics_opt_out: false,
        },
        isGuest: false,
      });

      const res = await avatarService.uploadAndSaveAvatar(
        mockArtisanUserId,
        'file:///mock/path/user_avatar_picked.jpg'
      );

      expect(res.success).toBe(true);
      expect(res.avatarUrl).toContain('/avatars/');
      expect(useAuthStore.getState().profile?.avatar_url).toBe(res.avatarUrl);
    });

    it('removes photo and reverts to clean default avatar (avatar_url = null)', async () => {
      useAuthStore.setState({
        user: { id: mockArtisanUserId, email: 'kamalimahendran0201@gmail.com' } as any,
        profile: {
          id: mockArtisanUserId,
          role: 'artisan',
          full_name: 'Kamali',
          avatar_url: 'https://supabase.co/storage/v1/object/public/avatars/avatar_123.jpg',
          preferred_language: 'en',
          onboarding_done: true,
          analytics_opt_out: false,
        },
        isGuest: false,
      });

      const res = await avatarService.removeAvatar(mockArtisanUserId);
      expect(res.success).toBe(true);
      expect(useAuthStore.getState().profile?.avatar_url).toBeNull();
    });

    it('safely handles avatar updates in Guest Demo Mode without database writes', async () => {
      useAuthStore.getState().loginAsGuest('artisan');

      const res = await avatarService.uploadAndSaveAvatar(
        'guest-maker-demo',
        'file:///mock/path/guest_preview.jpg'
      );

      expect(res.success).toBe(true);
      expect(useAuthStore.getState().profile?.avatar_url).toBe('file:///mock/path/guest_preview.jpg');
    });
  });
});
