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

jest.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: any) => o.android || o.default },
  Alert: { alert: jest.fn() },
  StyleSheet: { create: (s: any) => s },
}));

jest.mock('../src/services/api', () => ({
  apiClient: {
    request: jest.fn().mockResolvedValue({ success: true, data: {} }),
  },
}));

const mockSupabaseQuery = {
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn().mockResolvedValue({ data: { id: 'artisan-123', preferred_language: 'en' }, error: null }),
  update: jest.fn().mockReturnValue(Promise.resolve({ error: null })),
};

jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      signOut: jest.fn().mockResolvedValue({ error: null }),
      getSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
    },
    from: jest.fn().mockReturnValue(mockSupabaseQuery),
    rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
  },
}));

import { useAuthStore } from '../src/stores/authStore';
import { secureStorage } from '../src/services/secureStorage';
import i18n from '../src/i18n';
import { buildDefaultOrderSteps } from '../src/components/StatusTimeline';

describe('ARTIFEX: Application Fixes & Order Workflow Verification', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
  });

  describe('1. Language Persistence After Login & Session Management', () => {
    it('persists Tamil when selected and changes i18n language', async () => {
      await useAuthStore.getState().setLanguage('ta');

      expect(useAuthStore.getState().selectedLanguage).toBe('ta');
      expect(i18n.language).toBe('ta');

      const savedInStorage = await secureStorage.getItem('preferred_language');
      expect(savedInStorage).toBe('ta');
    });

    it('persists Hindi when selected and changes i18n language', async () => {
      await useAuthStore.getState().setLanguage('hi');

      expect(useAuthStore.getState().selectedLanguage).toBe('hi');
      expect(i18n.language).toBe('hi');

      const savedInStorage = await secureStorage.getItem('preferred_language');
      expect(savedInStorage).toBe('hi');
    });

    it('prevents remote default "en" profile from overwriting local non-English choice during initializeAuth', async () => {
      // Store 'ta' in secure store
      await secureStorage.setItem('preferred_language', 'ta');
      useAuthStore.setState({ selectedLanguage: 'ta' });

      // Run initializeAuth where mock Supabase returns preferred_language: 'en'
      await useAuthStore.getState().initializeAuth();

      // Selected language must remain 'ta' because local non-English has priority over remote default 'en'
      expect(useAuthStore.getState().selectedLanguage).toBe('ta');
      expect(i18n.language).toBe('ta');
    });

    it('preserves selected language on signOut so login screen remains in selected language', async () => {
      await useAuthStore.getState().setLanguage('hi');
      useAuthStore.getState().loginAsGuest('artisan');

      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().selectedLanguage).toBe('hi');

      await useAuthStore.getState().signOut();

      const postSignOut = useAuthStore.getState();
      expect(postSignOut.isAuthenticated).toBe(false);
      expect(postSignOut.user).toBeNull();
      // Language must NOT reset to English!
      expect(postSignOut.selectedLanguage).toBe('hi');
      expect(i18n.language).toBe('hi');
    });
  });

  describe('2. Order Workflow & Timeline Steps (6 Sequential Stages)', () => {
    it('generates all 6 sequential stages for English', () => {
      const timestamps = {
        enquiry: '2026-11-20T10:00:00Z',
        confirmed: '2026-11-20T11:00:00Z',
        in_production: '2026-11-21T09:00:00Z',
        ready_to_ship: '2026-11-22T14:00:00Z',
        shipped: '2026-11-22T16:00:00Z',
        delivered: '2026-11-24T12:00:00Z',
      };

      const steps = buildDefaultOrderSteps('en', timestamps);
      expect(steps.length).toBe(6);

      // Verify stage 1: Enquiry
      expect(steps[0].label).toBe('Enquiry');
      expect(steps[0].responsibleRole).toBe('artisan');
      expect(steps[0].date).toBe(timestamps.enquiry);

      // Verify stage 2: Confirmed
      expect(steps[1].label).toBe('Confirmed');
      expect(steps[1].responsibleRole).toBe('artisan');
      expect(steps[1].date).toBe(timestamps.confirmed);

      // Verify stage 3: In Production
      expect(steps[2].label).toBe('In Production');
      expect(steps[2].responsibleRole).toBe('artisan');
      expect(steps[2].date).toBe(timestamps.in_production);

      // Verify stage 4: Ready to Ship
      expect(steps[3].label).toBe('Ready to Ship');
      expect(steps[3].responsibleRole).toBe('artisan');
      expect(steps[3].date).toBe(timestamps.ready_to_ship);

      // Verify stage 5: Shipped
      expect(steps[4].label).toBe('Shipped');
      expect(steps[4].responsibleRole).toBe('buyer');
      expect(steps[4].date).toBe(timestamps.shipped);

      // Verify stage 6: Delivered / Escrow Release
      expect(steps[5].label).toBe('Delivered');
      expect(steps[5].responsibleRole).toBe('both');
      expect(steps[5].date).toBe(timestamps.delivered);
    });

    it('generates fully localized 6 stages for Tamil (ta)', () => {
      const steps = buildDefaultOrderSteps('ta');
      expect(steps.length).toBe(6);
      expect(steps[0].label).toBe('விசாரிப்பு');
      expect(steps[1].label).toBe('உறுதி செய்யப்பட்டது');
      expect(steps[2].label).toBe('உற்பத்தியில் உள்ளது');
      expect(steps[3].label).toBe('அனுப்பத் தயார்');
      expect(steps[4].label).toBe('அனுப்பப்பட்டது');
      expect(steps[5].label).toBe('வழங்கப்பட்டது');
    });

    it('generates fully localized 6 stages for Hindi (hi)', () => {
      const steps = buildDefaultOrderSteps('hi');
      expect(steps.length).toBe(6);
      expect(steps[0].label).toBe('पूछताछ');
      expect(steps[1].label).toBe('पुष्टीकृत');
      expect(steps[2].label).toBe('प्रगति पर');
      expect(steps[3].label).toBe('भेजने को तैयार');
      expect(steps[4].label).toBe('भेजा गया');
      expect(steps[5].label).toBe('डिलीवर हुआ');
    });
  });

  describe('3. Products Catalog Supabase Source of Truth', () => {
    it('verifies products.tsx does not export or depend on INITIAL_PRODUCTS static mock array', () => {
      const fs = require('fs');
      const path = require('path');
      const productsFile = fs.readFileSync(
        path.resolve(__dirname, '../app/(artisan)/products.tsx'),
        'utf8'
      );

      // Must NOT contain INITIAL_PRODUCTS
      expect(productsFile.includes('INITIAL_PRODUCTS')).toBe(false);
      // Must use catalogSupabaseService or supabase
      expect(productsFile.includes('catalogSupabaseService')).toBe(true);
      // Must have realtime subscription
      expect(productsFile.includes('.channel(')).toBe(true);
      // Must use useFocusEffect for fresh screen activation
      expect(productsFile.includes('useFocusEffect')).toBe(true);
    });
  });

  describe('4. Strict Role-Based Order Actions', () => {
    it('verifies artisan order screen contains 6 stage progression handlers and shipping modal', () => {
      const fs = require('fs');
      const path = require('path');
      const artisanOrders = fs.readFileSync(
        path.resolve(__dirname, '../app/(artisan)/orders.tsx'),
        'utf8'
      );

      expect(artisanOrders.includes('handleStartProduction')).toBe(true);
      expect(artisanOrders.includes('handleMarkReadyToShip')).toBe(true);
      expect(artisanOrders.includes('handleOpenShippingModal')).toBe(true);
      expect(artisanOrders.includes('handleConfirmShipping')).toBe(true);
      // Artisan cannot mark delivered directly:
      expect(artisanOrders.includes('Awaiting buyer delivery inspection')).toBe(true);
    });

    it('verifies buyer order screen has escrow release and carrier tracking', () => {
      const fs = require('fs');
      const path = require('path');
      const buyerOrders = fs.readFileSync(
        path.resolve(__dirname, '../app/(buyer)/orders.tsx'),
        'utf8'
      );

      expect(buyerOrders.includes('handleConfirmReceipt')).toBe(true);
      expect(buyerOrders.includes('carrier')).toBe(true);
      expect(buyerOrders.includes('tracking_no')).toBe(true);
      expect(buyerOrders.includes('buildDefaultOrderSteps')).toBe(true);
    });
  });
});
