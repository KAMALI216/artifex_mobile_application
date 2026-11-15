import Constants from 'expo-constants';
import { Platform } from 'react-native';

export interface MobileEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  apiBaseUrl: string;
  posthogKey: string;
  posthogHost: string;
  sentryDsn: string;
}

const getLocalFallbackUrl = (): string => {
  if (Platform.OS === 'android') {
    // Android emulator standard loopback to host PC
    return 'http://10.0.2.2:8000';
  }
  return 'http://10.208.57.94:8000';
};

const extra = Constants.expoConfig?.extra ?? {};

export const ENV: MobileEnv = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '',
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_BASE_URL || extra.apiBaseUrl || getLocalFallbackUrl(),
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY || extra.posthogKey || '',
  posthogHost:
    process.env.EXPO_PUBLIC_POSTHOG_HOST || extra.posthogHost || 'https://app.posthog.com',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN || extra.sentryDsn || '',
};

export const isTelemetryEnabled = (): boolean => Boolean(ENV.posthogKey.trim());
export const isSentryEnabled = (): boolean => Boolean(ENV.sentryDsn.trim());
