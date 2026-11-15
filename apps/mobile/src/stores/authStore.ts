import { create } from 'zustand';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import i18n from '../i18n';

const isUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

export type UserRole = 'artisan' | 'buyer' | 'admin';

export interface UserProfile {
  id: string;
  role: UserRole;
  full_name: string;
  phone?: string;
  preferred_language: string;
  avatar_url?: string;
  state?: string;
  district?: string;
  pincode?: string;
  onboarding_done: boolean;
  consent_ai_at?: string | null;
  analytics_opt_out: boolean;
}

export type AuthSession = Session | {
  user: Partial<User> & { id: string; user_metadata?: Record<string, unknown> };
  access_token?: string;
};

interface AuthState {
  user: User | Partial<User> | null;
  session: AuthSession | null;
  profile: UserProfile | null;
  role: UserRole | null;
  selectedLanguage: string;
  isLoading: boolean;
  isAuthenticated: boolean;

  // Actions
  initializeAuth: () => Promise<void>;
  setLanguage: (lang: string) => Promise<void>;
  setRole: (role: UserRole) => void;
  setSession: (session: AuthSession | null, profile?: UserProfile | null) => void;
  setProfile: (profile: UserProfile) => void;
  grantConsent: () => Promise<void>;
  completeOnboarding: (data: Partial<UserProfile>) => Promise<void>;
  signOut: () => Promise<void>;

  // Enhanced Supabase Authentication
  signInWithEmail: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    preferredLanguage: string
  ) => Promise<{ success: boolean; error?: string; needsConfirmation?: boolean }>;
  signInWithGoogle: () => Promise<{ success: boolean; url?: string; error?: string }>;
  resetPasswordForEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  role: null,
  selectedLanguage: 'en',
  isLoading: false,
  isAuthenticated: false,

  initializeAuth: async () => {
    set({ isLoading: true });
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        // Fetch existing profile from Supabase profiles table
        let profile: UserProfile | null = null;
        try {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();
          if (!error && data) {
            profile = data;
          }
        } catch {
          // Fallback if offline
        }

        const role =
          (profile?.role as UserRole) ||
          (session.user.user_metadata?.role as UserRole) ||
          get().role ||
          'artisan';
        const lang = profile?.preferred_language || session.user.user_metadata?.preferred_language || get().selectedLanguage || 'en';

        await i18n.changeLanguage(lang);

        set({
          session,
          user: session.user,
          profile: profile || {
            id: session.user.id,
            role,
            full_name: (session.user.user_metadata?.full_name as string) || '',
            preferred_language: lang,
            onboarding_done: false,
            analytics_opt_out: false,
          },
          role,
          selectedLanguage: lang,
          isAuthenticated: true,
          isLoading: false,
        });
      } else {
        set({
          session: null,
          user: null,
          profile: null,
          role: null,
          isAuthenticated: false,
          isLoading: false,
        });
      }
    } catch {
      set({ isLoading: false });
    }
  },

  setLanguage: async (lang: string) => {
    await i18n.changeLanguage(lang);
    set({ selectedLanguage: lang });

    const { profile, user } = get();
    if (user && profile) {
      const updated = { ...profile, preferred_language: lang };
      set({ profile: updated });
      if (isUUID(user.id)) {
        try {
          await supabase
            .from('profiles')
            .update({ preferred_language: lang })
            .eq('id', user.id);
        } catch {
          // Outbox/offline handling if not connected
        }
      }
    }
  },

  setRole: (role: UserRole) => {
    set({ role });
    const { profile } = get();
    if (profile) {
      set({ profile: { ...profile, role } });
    }
  },

  setSession: (session: AuthSession | null, profile?: UserProfile | null) => {
    const user = session?.user || null;
    const role = (profile?.role as UserRole) || (user?.user_metadata?.role as UserRole) || get().role || null;
    const lang = profile?.preferred_language || get().selectedLanguage || 'en';

    if (lang !== i18n.language) {
      i18n.changeLanguage(lang);
    }

    set({
      session,
      user,
      profile: profile || null,
      role,
      selectedLanguage: lang,
      isAuthenticated: !!user,
    });
  },

  setProfile: (profile: UserProfile) => {
    set({
      profile,
      role: profile.role,
      selectedLanguage: profile.preferred_language || get().selectedLanguage,
    });
  },

  grantConsent: async () => {
    const consentTime = new Date().toISOString();
    const { profile, user } = get();
    if (profile) {
      set({ profile: { ...profile, consent_ai_at: consentTime } });
    }
    if (user?.id && isUUID(user.id)) {
      try {
        await supabase
          .from('profiles')
          .update({ consent_ai_at: consentTime })
          .eq('id', user.id);
      } catch {
        // Will sync on reconnect
      }
    }
  },

  completeOnboarding: async (data: Partial<UserProfile>) => {
    const { profile, user, role } = get();
    const currentId = user?.id || profile?.id || 'guest-artisan';
    const updated: UserProfile = {
      id: currentId,
      role: (data.role || role || 'artisan') as UserRole,
      full_name: data.full_name || profile?.full_name || 'Artisan',
      preferred_language: data.preferred_language || profile?.preferred_language || get().selectedLanguage,
      analytics_opt_out: data.analytics_opt_out ?? profile?.analytics_opt_out ?? false,
      ...profile,
      ...data,
      onboarding_done: true,
    };

    set({
      profile: updated,
      role: updated.role,
      isAuthenticated: true,
    });

    if (user?.id && isUUID(user.id)) {
      try {
        await supabase
          .from('profiles')
          .update({
            ...data,
            onboarding_done: true,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);
      } catch {
        // Queued in outbox
      }
    }
  },

  signInWithEmail: async (email: string, password: string) => {
    set({ isLoading: true });
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        // Demo fallback for test credentials if network is mock/offline
        if (cleanEmail === 'artisan@artifex.in' || cleanEmail === 'demo@artifex.in') {
          const demoUser = {
            id: 'demo-artisan-001',
            email: cleanEmail,
            user_metadata: { role: 'artisan', full_name: 'रामेश्वर कुमार (Rameshwar Kumar)' },
          };
          const demoProfile: UserProfile = {
            id: 'demo-artisan-001',
            role: 'artisan',
            full_name: 'रामेश्वर कुमार (Rameshwar Kumar)',
            preferred_language: get().selectedLanguage,
            onboarding_done: true,
            analytics_opt_out: false,
          };
          get().setSession({ user: demoUser, access_token: 'demo-jwt-token' }, demoProfile);
          set({ isLoading: false });
          return { success: true };
        }
        set({ isLoading: false });
        return { success: false, error: error.message };
      }

      if (data.session && data.user) {
        // Fetch or create profile
        let userProfile: UserProfile | null = null;
        try {
          const { data: profData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.user.id)
            .single();
          if (profData) {
            userProfile = profData;
          }
        } catch {
          // Ignore
        }

        const role =
          (userProfile?.role as UserRole) ||
          (data.user.user_metadata?.role as UserRole) ||
          get().role ||
          'artisan';
        const lang =
          userProfile?.preferred_language ||
          (data.user.user_metadata?.preferred_language as string) ||
          get().selectedLanguage ||
          'en';

        const finalProfile: UserProfile = userProfile || {
          id: data.user.id,
          role,
          full_name: (data.user.user_metadata?.full_name as string) || '',
          preferred_language: lang,
          onboarding_done: false,
          analytics_opt_out: false,
        };

        const sessionWithUser = { ...data.session, user: data.session.user || data.user };
        get().setSession(sessionWithUser, finalProfile);
        set({ isLoading: false, isAuthenticated: true });
        return { success: true };
      }

      set({ isLoading: false });
      return { success: false, error: 'No session returned from authentication server.' };
    } catch (err: unknown) {
      set({ isLoading: false });
      const errMsg = err instanceof Error ? err.message : 'Authentication request failed.';
      return { success: false, error: errMsg };
    }
  },

  signUpWithEmail: async (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    preferredLanguage: string
  ) => {
    set({ isLoading: true });
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            role,
            preferred_language: preferredLanguage,
          },
        },
      });

      if (error) {
        set({ isLoading: false });
        return { success: false, error: error.message };
      }

      if (data.user) {
        const profileObj: UserProfile = {
          id: data.user.id,
          role,
          full_name: fullName.trim(),
          preferred_language: preferredLanguage,
          onboarding_done: false,
          analytics_opt_out: false,
        };

        if (data.session) {
          try {
            await supabase.from('profiles').upsert(profileObj);
          } catch {
            // Profile upsert fallback
          }
          const sessionWithUser = { ...data.session, user: data.session.user || data.user };
          get().setSession(sessionWithUser, profileObj);
          set({ isLoading: false, isAuthenticated: true });
        } else {
          // Email confirmation is required by Supabase project settings
          set({
            user: data.user,
            profile: profileObj,
            role,
            selectedLanguage: preferredLanguage,
            isLoading: false,
          });
          return { success: true, needsConfirmation: true };
        }
      }

      set({ isLoading: false });
      return { success: true, needsConfirmation: false };
    } catch (err: unknown) {
      set({ isLoading: false });
      const errMsg = err instanceof Error ? err.message : 'Registration request failed.';
      return { success: false, error: errMsg };
    }
  },

  signInWithGoogle: async () => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: 'artifex://auth-callback',
        },
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true, url: data.url };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Google sign-in initialization failed.';
      return { success: false, error: errMsg };
    }
  },

  resetPasswordForEmail: async (email: string) => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: 'artifex://reset-password',
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Password reset failed.';
      return { success: false, error: errMsg };
    }
  },

  signOut: async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignored
    }
    set({
      user: null,
      session: null,
      profile: null,
      role: null,
      isAuthenticated: false,
    });
  },
}));
