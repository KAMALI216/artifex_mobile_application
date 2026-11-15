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

jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
      signInWithPassword: jest.fn().mockImplementation(async ({ email }) => ({
        data: {
          user: { id: 'usr-email-1', email, user_metadata: { role: 'artisan' } },
          session: { access_token: 'jwt-123', user: { id: 'usr-email-1', email, user_metadata: { role: 'artisan' } } },
        },
        error: null,
      })),
      signUp: jest.fn().mockImplementation(async ({ email, options }) => ({
        data: {
          user: {
            id: 'usr-new-1',
            email,
            user_metadata: { role: options?.data?.role || 'artisan', full_name: options?.data?.full_name || 'New Maker' },
          },
          session: {
            access_token: 'jwt-new',
            user: {
              id: 'usr-new-1',
              email,
              user_metadata: { role: options?.data?.role || 'artisan', full_name: options?.data?.full_name || 'New Maker' },
            },
          },
        },
        error: null,
      })),
      signInWithOAuth: jest.fn().mockResolvedValue({
        data: { url: 'https://accounts.google.com/o/oauth2' },
        error: null,
      }),
      resetPasswordForEmail: jest.fn().mockResolvedValue({ error: null }),
      signInWithOtp: jest.fn().mockResolvedValue({ error: null }),
      verifyOtp: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signOut: jest.fn().mockResolvedValue({ error: null }),
    },
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: null, error: null }),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      insert: jest.fn().mockResolvedValue({ error: null }),
      update: jest.fn().mockResolvedValue({ error: null }),
      upsert: jest.fn().mockResolvedValue({ error: null }),
    }),
  },
}));

import { useAuthStore } from '../src/stores/authStore';

describe('Auth Store (Zustand)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      role: null,
      selectedLanguage: 'hi',
      isLoading: false,
      isAuthenticated: false,
    });
  });

  it('should initialize with default unauthenticated state', () => {
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.role).toBeNull();
    expect(state.user).toBeNull();
  });

  it('should allow setting and switching languages', async () => {
    await useAuthStore.getState().setLanguage('ta');
    expect(useAuthStore.getState().selectedLanguage).toBe('ta');

    await useAuthStore.getState().setLanguage('te');
    expect(useAuthStore.getState().selectedLanguage).toBe('te');
  });

  it('should allow selecting artisan and buyer roles', () => {
    useAuthStore.getState().setRole('artisan');
    expect(useAuthStore.getState().role).toBe('artisan');

    useAuthStore.getState().setRole('buyer');
    expect(useAuthStore.getState().role).toBe('buyer');
  });

  it('should set session and derive authentication status', () => {
    const mockSession = {
      user: { id: 'usr-123', email: 'test@artifex.in', user_metadata: { role: 'artisan' } },
      access_token: 'valid_jwt_token',
    };

    useAuthStore.getState().setSession(mockSession);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.id).toBe('usr-123');
    expect(state.role).toBe('artisan');
  });

  it('should grant informed AI & media consent and set timestamp', async () => {
    useAuthStore.setState({
      profile: {
        id: 'usr-123',
        role: 'artisan',
        full_name: 'रामेश्वर',
        preferred_language: 'hi',
        onboarding_done: false,
        analytics_opt_out: false,
      },
    });

    await useAuthStore.getState().grantConsent();
    const updated = useAuthStore.getState().profile;
    expect(updated?.consent_ai_at).toBeDefined();
    expect(typeof updated?.consent_ai_at).toBe('string');
  });

  it('should complete profile onboarding with role-specific details', async () => {
    await useAuthStore.getState().completeOnboarding({
      full_name: 'रामेश्वर कुमार',
      role: 'artisan',
      state: 'Uttar Pradesh',
      district: 'Gorakhpur',
      analytics_opt_out: true,
    });

    const state = useAuthStore.getState();
    expect(state.profile?.onboarding_done).toBe(true);
    expect(state.profile?.full_name).toBe('रामेश्वर कुमार');
    expect(state.profile?.analytics_opt_out).toBe(true);
  });

  it('should cleanly sign out and clear session state', async () => {
    useAuthStore.setState({
      user: { id: 'usr-123' },
      isAuthenticated: true,
      role: 'artisan',
    });

    await useAuthStore.getState().signOut();
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.role).toBeNull();
  });

  it('should sign in with email and password via Supabase', async () => {
    const res = await useAuthStore.getState().signInWithEmail('artisan@artifex.in', 'Password123');
    expect(res.success).toBe(true);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.email).toBe('artisan@artifex.in');
  });

  it('should register a new artisan with full name, role and language', async () => {
    const res = await useAuthStore.getState().signUpWithEmail(
      'new@artifex.in',
      'SecurePass123',
      'New Maker',
      'artisan',
      'ta'
    );
    expect(res.success).toBe(true);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.profile?.full_name).toBe('New Maker');
  });

  it('should request a password reset email via Supabase', async () => {
    const res = await useAuthStore.getState().resetPasswordForEmail('artisan@artifex.in');
    expect(res.success).toBe(true);
  });

  it('should initiate Google OAuth sign-in flow', async () => {
    const res = await useAuthStore.getState().signInWithGoogle();
    expect(res.success).toBe(true);
    expect(res.url).toContain('google');
  });
});
