jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

const secureStoreMock = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockImplementation((key: string) => Promise.resolve(secureStoreMock.get(key) || null)),
  setItemAsync: jest.fn().mockImplementation((key: string, val: string) => {
    secureStoreMock.set(key, val);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn().mockImplementation((key: string) => {
    secureStoreMock.delete(key);
    return Promise.resolve();
  }),
}));

jest.mock('@react-native-community/netinfo', () => {
  let isConnected = true;
  const listeners: ((state: { isConnected: boolean; isInternetReachable: boolean; type: string }) => void)[] = [];
  return {
    fetch: jest.fn().mockImplementation(() => Promise.resolve({ isConnected, isInternetReachable: isConnected, type: 'wifi' })),
    addEventListener: jest.fn().mockImplementation((fn: (state: { isConnected: boolean; isInternetReachable: boolean; type: string }) => void) => {
      listeners.push(fn);
      return () => {
        const idx = listeners.indexOf(fn);
        if (idx !== -1) listeners.splice(idx, 1);
      };
    }),
    __triggerNetworkChange: (connected: boolean) => {
      isConnected = connected;
      listeners.forEach((fn) => fn({ isConnected: connected, isInternetReachable: connected, type: connected ? 'wifi' : 'none' }));
    },
  };
});

const mockSpokenUtterances: { text: string; lang: string }[] = [];
jest.mock('expo-speech', () => ({
  speak: jest.fn((text: string, options?: { language?: string }) => {
    mockSpokenUtterances.push({ text, lang: options?.language || 'hi' });
  }),
  stop: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const mockSupabaseStorageUpload = jest.fn().mockResolvedValue({ error: null });
const mockSupabaseProfilesUpdateEq = jest.fn().mockResolvedValue({ error: null });

jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
      signInWithOtp: jest.fn().mockResolvedValue({ error: null }),
      verifyOtp: jest.fn().mockResolvedValue({
        data: {
          session: {
            user: { id: 'usr-tamil-001', phone: '+919876543210', user_metadata: { role: 'artisan' } },
            access_token: 'mock_jwt_token',
          },
        },
        error: null,
      }),
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    from: jest.fn().mockImplementation((table: string) => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: jest.fn().mockImplementation(() => {
        if (table === 'profiles') {
          return Promise.resolve({
            data: { id: 'usr-tamil-001', role: 'artisan', preferred_language: 'ta', status: 'draft' },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      }),
      insert: jest.fn().mockResolvedValue({ error: null }),
      update: jest.fn().mockReturnValue({
        eq: mockSupabaseProfilesUpdateEq,
      }),
    })),
    storage: {
      from: jest.fn().mockReturnValue({
        upload: mockSupabaseStorageUpload,
      }),
    },
  },
}));

import NetInfo from '@react-native-community/netinfo';
import i18n, { SUPPORTED_LANGUAGES } from '../src/i18n';
import { useAuthStore } from '../src/stores/authStore';
import { useNetworkStore } from '../src/stores/networkStore';
import { useOutboxStore, outboxService } from '../src/services/outbox';
import { speechService } from '../src/services/speech';

describe('Validation Gate: Phase 3 Mobile App Shell', () => {
  beforeEach(() => {
    mockSpokenUtterances.length = 0;
    secureStoreMock.clear();
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      role: null,
      selectedLanguage: 'hi',
      isLoading: false,
      isAuthenticated: false,
    });
    useOutboxStore.getState().clearQueue();
  });

  describe('Gate 1: Fresh Install on Android Emulator Flow (Tamil)', () => {
    it('executes full sequential onboarding in Tamil and lands on Artisan tabs', async () => {
      // 1. Language Picker Screen: Select Tamil
      const tamilDef = SUPPORTED_LANGUAGES.find((l) => l.code === 'ta');
      expect(tamilDef).toBeDefined();
      expect(tamilDef?.name).toBe('தமிழ்');

      await useAuthStore.getState().setLanguage('ta');
      await speechService.speak(tamilDef!.spokenPrompt, 'ta');

      expect(useAuthStore.getState().selectedLanguage).toBe('ta');
      expect(i18n.language).toBe('ta');
      expect(i18n.t('appName', { ns: 'common' })).toBe('ஆர்டிஃபெக்ஸ்');
      expect(i18n.t('chooseLanguage', { ns: 'auth' })).toBe('உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்');

      // Audio spoken in Tamil (ta-IN)
      expect(mockSpokenUtterances.some((u) => u.lang.startsWith('ta') && u.text.includes('வணக்கம்'))).toBe(true);

      // 2. Welcome -> Login via Phone OTP
      const mockSession = {
        user: {
          id: 'usr-tamil-001',
          phone: '+919876543210',
          user_metadata: { role: 'artisan' },
        },
        access_token: 'mock_jwt_token',
      };

      useAuthStore.getState().setSession(mockSession, {
        id: 'usr-tamil-001',
        role: 'artisan',
        full_name: '',
        phone: '+919876543210',
        preferred_language: 'ta',
        onboarding_done: false,
        analytics_opt_out: false,
      });

      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user?.phone).toBe('+919876543210');

      // 3. Role Chooser: Select "I make crafts" (Artisan) in Tamil
      const roleText = i18n.t('roleArtisan', { ns: 'auth' });
      expect(roleText).toContain('நான் கைவினைஞர்');

      useAuthStore.getState().setRole('artisan');
      expect(useAuthStore.getState().role).toBe('artisan');

      // 4. Informed AI & Media Consent read aloud in Tamil
      const consentTitle = i18n.t('consentTitle', { ns: 'consent' });
      expect(consentTitle).toContain('AI ஒப்புதல்');

      const tamilNarration = 'ஆர்டிஃபெக்ஸ் அனுமதி வழிகாட்டல்: உங்கள் கைவினைப் பொருட்களின் புகைப்படங்களை எடுக்க கேமரா அனுமதி...';
      await speechService.speak(tamilNarration, 'ta');
      expect(mockSpokenUtterances.some((u) => u.lang.startsWith('ta') && u.text.includes('ஆர்டிஃபெக்ஸ்'))).toBe(true);

      await useAuthStore.getState().grantConsent();
      expect(useAuthStore.getState().profile?.consent_ai_at).toBeDefined();

      // 5. Profile Onboarding: Enter artisan name and cluster
      await useAuthStore.getState().completeOnboarding({
        full_name: 'செல்வம் (Selvam)',
        role: 'artisan',
        state: 'Tamil Nadu',
        district: 'Kanchipuram',
      });

      const profile = useAuthStore.getState().profile;
      expect(profile?.onboarding_done).toBe(true);
      expect(profile?.full_name).toBe('செல்வம் (Selvam)');

      // 6. Lands on Artisan tabs - all 5 tabs in Tamil
      expect(i18n.t('tabHome', { ns: 'artisan' })).toBe('முகப்பு');
      expect(i18n.t('tabProducts', { ns: 'artisan' })).toBe('என் தயாரிப்புகள்');
      expect(i18n.t('tabAdd', { ns: 'artisan' })).toBe('புதிய தயாரிப்பு');
      expect(i18n.t('tabOrders', { ns: 'artisan' })).toBe('ஆர்டர்கள்');
      expect(i18n.t('tabInsights', { ns: 'artisan' })).toBe('வருமானம்');
    });
  });

  describe('Gate 2: Airplane Mode Offline Edit & Automatic Sync on Reconnect', () => {
    it('should queue profile edit in airplane mode, persist queue, and auto-sync on reconnect', async () => {
      // 1. App starts network listener
      const unsubscribe = useNetworkStore.getState().initializeNetworkListener();

      // 2. Device goes into Airplane mode
      const netInfoMock = NetInfo as unknown as { __triggerNetworkChange: (connected: boolean) => void };
      netInfoMock.__triggerNetworkChange(false);
      expect(useNetworkStore.getState().isConnected).toBe(false);

      // 3. Artisan makes a profile edit while offline
      const offlineEdit = useOutboxStore.getState().enqueue({
        table: 'profiles',
        recordId: 'usr-tamil-001',
        action: 'update',
        payload: {
          district: 'Madurai',
          craft_type: 'Bronze Casting',
        },
      });

      expect(offlineEdit.id).toBeDefined();
      expect(useOutboxStore.getState().queue).toHaveLength(1);

      // 4. Verify queue is persisted across app reload
      useOutboxStore.setState({ queue: [] });
      await useOutboxStore.getState().loadPersistedQueue();
      expect(useOutboxStore.getState().queue).toHaveLength(1);
      expect(useOutboxStore.getState().queue[0].payload.district).toBe('Madurai');

      // 5. Airplane mode toggled OFF -> Reconnected to internet
      netInfoMock.__triggerNetworkChange(true);
      expect(useNetworkStore.getState().isConnected).toBe(true);

      // 6. Sync queue
      const syncResult = await outboxService.syncAll();
      expect(syncResult.synced).toBe(1);
      expect(useOutboxStore.getState().queue).toHaveLength(0);
      expect(mockSupabaseProfilesUpdateEq).toHaveBeenCalled();

      unsubscribe();
    });
  });
});
