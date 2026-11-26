import { create } from 'zustand';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { notificationRealtime } from '../services/notificationRealtime';
import { secureStorage } from '../services/secureStorage';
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
  email?: string;
  phone?: string | null;
  preferred_language: string;
  avatar_url?: string | null;
  state?: string | null;
  district?: string | null;
  pincode?: string | null;
  onboarding_done: boolean;
  consent_ai_at?: string | null;
  analytics_opt_out: boolean;
  // Artisan specific extensions
  craft_type?: string | null;
  craft_cluster?: string | null;
  years_experience?: number | null;
  bio?: string | Record<string, string> | null;
  story_audio_path?: string | null;
  verified?: boolean;
  rating_avg?: number | null;
  rating_count?: number | null;
  // Buyer specific extensions
  business_name?: string | null;
  buyer_type?: string | null;
  gst_number?: string | null;
  city?: string | null;
  interests?: string[];
  monthly_volume_band?: string | null;
  updated_at?: string;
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
  isGuest: boolean;
  selectedLanguage: string;
  isLoading: boolean;
  isAuthenticated: boolean;

  // Actions
  initializeAuth: () => Promise<void>;
  loginAsGuest: (role: UserRole) => void;
  setLanguage: (lang: string) => Promise<void>;
  setRole: (role: UserRole) => void;
  setSession: (session: AuthSession | null, profile?: UserProfile | null) => void;
  setProfile: (profile: UserProfile) => void;
  grantConsent: () => Promise<void>;
  completeOnboarding: (data: Partial<UserProfile>) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<{ success: boolean; error?: string }>;
  fetchProfile: (userId: string) => Promise<UserProfile | null>;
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
  isGuest: false,
  selectedLanguage: 'en',
  isLoading: false,
  isAuthenticated: false,

  loginAsGuest: (role: UserRole) => {
    const isArtisan = role === 'artisan';
    const guestId = isArtisan ? 'guest-maker-demo' : 'guest-buyer-demo';
    const guestUser = {
      id: guestId,
      email: isArtisan ? 'maker.demo@artifex.guest' : 'buyer.demo@artifex.guest',
      user_metadata: { role, full_name: isArtisan ? 'Demo Maker' : 'Demo Buyer', is_guest: true },
    };
    const guestProfile: UserProfile = {
      id: guestId,
      role,
      full_name: isArtisan ? 'Demo Maker' : 'Demo Buyer',
      email: isArtisan ? 'maker.demo@artifex.guest' : 'buyer.demo@artifex.guest',
      preferred_language: get().selectedLanguage || 'en',
      onboarding_done: true,
      analytics_opt_out: true,
      phone: '+91 00000 00000',
      state: isArtisan ? 'India' : 'Pan-India',
      district: isArtisan ? 'National Guild' : 'Mumbai',
      pincode: '000000',
      craft_type: isArtisan ? 'Traditional Indian Crafts' : undefined,
      craft_cluster: isArtisan ? 'Craft Exploration Studio' : undefined,
      years_experience: isArtisan ? 10 : undefined,
      bio: isArtisan ? 'Curated guest explorer profile for previewing Indian artisanal craft production.' : undefined,
      business_name: !isArtisan ? 'Heritage Craft Curators (Demo)' : undefined,
      city: !isArtisan ? 'Mumbai' : undefined,
      buyer_type: !isArtisan ? 'wholesaler' : undefined,
      gst_number: !isArtisan ? 'DEMO-GST-0000' : undefined,
    };

    set({
      user: guestUser,
      session: { user: guestUser, access_token: 'guest_demo_token' },
      profile: guestProfile,
      role,
      isGuest: true,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  initializeAuth: async () => {
    set({ isLoading: true });
    try {
      // 1. Restore persisted language preference from secureStorage
      let persistedLang: string | null = null;
      try {
        persistedLang = await secureStorage.getItem('preferred_language');
      } catch {
        // Fallback to memory
      }
      const initialLocalLang = persistedLang || get().selectedLanguage || 'en';
      await i18n.changeLanguage(initialLocalLang);
      set({ selectedLanguage: initialLocalLang });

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
            profile = { ...data, email: session.user.email };
          }
        } catch {
          // Fallback if offline
        }

        const role =
          (profile?.role as UserRole) ||
          (session.user.user_metadata?.role as UserRole) ||
          get().role ||
          'artisan';

        // Retrieve saved artisan or buyer specific details from Supabase
        if (session.user.id && isUUID(session.user.id)) {
          try {
            if (role === 'artisan') {
              const { data: artData } = await supabase
                .from('artisan_profiles')
                .select('*')
                .eq('profile_id', session.user.id)
                .maybeSingle();
              if (artData && profile) {
                const bioVal = typeof artData.bio === 'object' && artData.bio !== null ? (artData.bio as any).en || '' : artData.bio;
                profile = { ...profile, ...artData, bio: bioVal };
              }
            } else if (role === 'buyer') {
              const { data: buyData } = await supabase
                .from('buyer_profiles')
                .select('*')
                .eq('profile_id', session.user.id)
                .maybeSingle();
              if (buyData && profile) {
                profile = { ...profile, ...buyData };
              }
            }
          } catch {
            // Fallback
          }
        }

        const profileLang = profile?.preferred_language || (session.user.user_metadata?.preferred_language as string);

        // Language Priority: Local selection (e.g. Tamil or Hindi) must NOT be overwritten by profile's default 'en'.
        let lang = initialLocalLang;
        if (initialLocalLang === 'ta' || initialLocalLang === 'hi') {
          lang = initialLocalLang;
        } else if (profileLang && profileLang !== 'en') {
          lang = profileLang;
        } else {
          lang = initialLocalLang || profileLang || 'en';
        }

        await i18n.changeLanguage(lang);
        await secureStorage.setItem('preferred_language', lang).catch(() => { });

        if (profile) {
          profile.preferred_language = lang;
          if (profileLang !== lang && isUUID(session.user.id)) {
            void supabase
              .from('profiles')
              .update({ preferred_language: lang })
              .eq('id', session.user.id)
              .then(() => { }, () => { });
          }
        }

        set({
          session,
          user: session.user,
          profile: profile || {
            id: session.user.id,
            role,
            full_name: (session.user.user_metadata?.full_name as string) || '',
            email: session.user.email,
            preferred_language: lang,
            onboarding_done: false,
            analytics_opt_out: false,
          },
          role,
          isGuest: false,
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
          isGuest: false,
          selectedLanguage: initialLocalLang,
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
    await secureStorage.setItem('preferred_language', lang).catch(() => { });
    set({ selectedLanguage: lang });

    const { profile, user } = get();
    if (profile) {
      set({ profile: { ...profile, preferred_language: lang } });
    }
    if (user && isUUID(user.id)) {
      try {
        await supabase
          .from('profiles')
          .update({ preferred_language: lang })
          .eq('id', user.id);
      } catch {
        // Outbox/offline handling if not connected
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
    const currentLang = get().selectedLanguage || 'en';
    const profileLang = profile?.preferred_language;

    let lang = currentLang;
    if (currentLang === 'ta' || currentLang === 'hi') {
      lang = currentLang;
    } else if (profileLang && profileLang !== 'en') {
      lang = profileLang;
    } else {
      lang = currentLang || profileLang || 'en';
    }

    if (lang !== i18n.language) {
      i18n.changeLanguage(lang);
    }
    secureStorage.setItem('preferred_language', lang).catch(() => { });

    if (profile) {
      profile.preferred_language = lang;
    }

    const isGuest = !!(user?.user_metadata as any)?.is_guest || (typeof user?.id === 'string' && user.id.startsWith('guest-')) || false;

    set({
      session,
      user,
      profile: profile || null,
      role,
      isGuest,
      selectedLanguage: lang,
      isAuthenticated: !!user,
    });
  },

  setProfile: (profile: UserProfile) => {
    const currentLang = get().selectedLanguage;
    const effectiveLang = (currentLang === 'ta' || currentLang === 'hi')
      ? currentLang
      : (profile.preferred_language || currentLang || 'en');
    set({
      profile,
      role: profile.role,
      selectedLanguage: effectiveLang,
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
      updated_at: new Date().toISOString(),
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
          .upsert({
            id: user.id,
            role: updated.role,
            full_name: updated.full_name,
            state: updated.state || null,
            district: updated.district || null,
            phone: updated.phone || null,
            avatar_url: updated.avatar_url || null,
            preferred_language: updated.preferred_language || 'en',
            analytics_opt_out: updated.analytics_opt_out ?? false,
            onboarding_done: true,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'id' });

        if (updated.role === 'artisan') {
          await supabase
            .from('artisan_profiles')
            .upsert({
              profile_id: user.id,
              craft_type: data.craft_type || updated.craft_type || null,
              craft_cluster: data.craft_cluster || updated.craft_cluster || null,
              years_experience: updated.years_experience ?? 0,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'profile_id' });
        } else if (updated.role === 'buyer') {
          await supabase
            .from('buyer_profiles')
            .upsert({
              profile_id: user.id,
              business_name: data.business_name || updated.business_name || null,
              city: data.city || updated.city || null,
              buyer_type: (updated.buyer_type as any) || 'individual',
              updated_at: new Date().toISOString(),
            }, { onConflict: 'profile_id' });
        }
      } catch (err) {
        console.error('Error saving profile during onboarding:', err);
      }
    }
  },

  updateProfile: async (data: Partial<UserProfile>) => {
    const { profile, user, isGuest } = get();
    if (!profile) return { success: false, error: 'No active profile to update' };

    const updated: UserProfile = {
      ...profile,
      ...data,
      updated_at: new Date().toISOString(),
    };

    set({
      profile: updated,
      role: updated.role,
      selectedLanguage: updated.preferred_language || get().selectedLanguage,
    });

    if (isGuest) {
      // Guest demo mode: safe in-memory update, do not modify actual database records
      return { success: true };
    }

    const targetId = user?.id || profile.id;
    if (targetId && isUUID(targetId)) {
      try {
        const { error: profErr } = await supabase
          .from('profiles')
          .update({
            full_name: updated.full_name,
            phone: updated.phone || null,
            state: updated.state || null,
            district: updated.district || null,
            pincode: updated.pincode || null,
            avatar_url: updated.avatar_url || null,
            preferred_language: updated.preferred_language,
            analytics_opt_out: updated.analytics_opt_out,
            updated_at: new Date().toISOString(),
          })
          .eq('id', targetId);

        if (profErr) throw profErr;

        if (updated.role === 'artisan') {
          const bioObj = typeof updated.bio === 'string' ? { en: updated.bio } : updated.bio || { en: '' };
          const { error: artErr } = await supabase
            .from('artisan_profiles')
            .upsert({
              profile_id: targetId,
              craft_type: updated.craft_type || null,
              craft_cluster: updated.craft_cluster || null,
              years_experience: updated.years_experience ?? 0,
              bio: bioObj,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'profile_id' });

          if (artErr) throw artErr;
        } else if (updated.role === 'buyer') {
          const { error: buyErr } = await supabase
            .from('buyer_profiles')
            .upsert({
              profile_id: targetId,
              business_name: updated.business_name || null,
              buyer_type: (updated.buyer_type as any) || 'individual',
              gst_number: updated.gst_number || null,
              city: updated.city || null,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'profile_id' });

          if (buyErr) throw buyErr;
        }

        return { success: true };
      } catch (err: any) {
        console.error('Error updating profile in Supabase:', err);
        return { success: false, error: err?.message || 'Failed to update profile' };
      }
    }
    return { success: true };
  },

  fetchProfile: async (userId: string) => {
    try {
      const { data: prof, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      if (error || !prof) return null;

      let merged: UserProfile = { ...prof, email: get().user?.email };
      if (prof.role === 'artisan') {
        const { data: art } = await supabase
          .from('artisan_profiles')
          .select('*')
          .eq('profile_id', userId)
          .maybeSingle();
        if (art) {
          const bioVal = typeof art.bio === 'object' && art.bio !== null ? (art.bio as any).en || '' : art.bio;
          merged = { ...merged, ...art, bio: bioVal };
        }
      } else if (prof.role === 'buyer') {
        const { data: buy } = await supabase
          .from('buyer_profiles')
          .select('*')
          .eq('profile_id', userId)
          .maybeSingle();
        if (buy) merged = { ...merged, ...buy };
      }
      set({ profile: merged, role: merged.role, isGuest: false });
      return merged;
    } catch {
      return null;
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
        set({ isLoading: false });
        return { success: false, error: error.message };
      }

      if (data.session && data.user) {
        // Fetch real database profile
        let userProfile: UserProfile | null = null;
        try {
          const { data: profData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.user.id)
            .single();
          if (profData) {
            userProfile = { ...profData, email: data.user.email };
          }
        } catch {
          // Ignore
        }

        const role =
          (userProfile?.role as UserRole) ||
          (data.user.user_metadata?.role as UserRole) ||
          get().role ||
          'artisan';

        // Retrieve saved artisan or buyer specific details from Supabase
        try {
          if (role === 'artisan') {
            const { data: artData } = await supabase
              .from('artisan_profiles')
              .select('*')
              .eq('profile_id', data.user.id)
              .maybeSingle();
            if (artData && userProfile) {
              const bioVal = typeof artData.bio === 'object' && artData.bio !== null ? (artData.bio as any).en || '' : artData.bio;
              userProfile = { ...userProfile, ...artData, bio: bioVal };
            }
          } else if (role === 'buyer') {
            const { data: buyData } = await supabase
              .from('buyer_profiles')
              .select('*')
              .eq('profile_id', data.user.id)
              .maybeSingle();
            if (buyData && userProfile) {
              userProfile = { ...userProfile, ...buyData };
            }
          }
        } catch {
          // Ignore
        }

        const currentLang = get().selectedLanguage || 'en';
        const profileLang = userProfile?.preferred_language || (data.user.user_metadata?.preferred_language as string);

        let lang = currentLang;
        if (currentLang === 'ta' || currentLang === 'hi') {
          lang = currentLang;
        } else if (profileLang && profileLang !== 'en') {
          lang = profileLang;
        } else {
          lang = currentLang || profileLang || 'en';
        }

        await i18n.changeLanguage(lang);
        await secureStorage.setItem('preferred_language', lang).catch(() => { });

        if (userProfile) {
          userProfile.preferred_language = lang;
          if (profileLang !== lang && isUUID(data.user.id)) {
            void supabase
              .from('profiles')
              .update({ preferred_language: lang })
              .eq('id', data.user.id)
              .then(() => { }, () => { });
          }
        }

        const finalProfile: UserProfile = userProfile || {
          id: data.user.id,
          role,
          full_name: (data.user.user_metadata?.full_name as string) || '',
          email: data.user.email,
          preferred_language: lang,
          onboarding_done: false,
          analytics_opt_out: false,
        };

        const sessionWithUser = { ...data.session, user: data.session.user || data.user };
        get().setSession(sessionWithUser, finalProfile);
        set({ isLoading: false, isAuthenticated: true, isGuest: false, selectedLanguage: lang });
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
      notificationRealtime.reset();
      // Guard against network hang with a 3-second timeout race
      await Promise.race([
        supabase.auth.signOut(),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch {
      // Ignored
    }
    const currentLang = get().selectedLanguage || 'en';
    set({
      user: null,
      session: null,
      profile: null,
      role: null,
      isGuest: false,
      isAuthenticated: false,
      isLoading: false,
      selectedLanguage: currentLang,
    });
  },
}));
