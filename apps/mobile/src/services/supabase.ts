import './polyfills';
import { createClient } from '@supabase/supabase-js';
import { secureStorage } from './secureStorage';

const ExpoSecureStoreAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    return await secureStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    await secureStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    await secureStorage.deleteItem(key);
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
