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

/**
 * Normalizes an API base URL ensuring:
 * 1. Trailing slashes are stripped.
 * 2. The standard '/api/v1' prefix is preserved and not duplicated.
 */
function normalizeApiBaseUrl(url: string): string {
  let cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned.endsWith('/api/v1')) {
    // If user provided root e.g. http://10.40.232.94:8000, append /api/v1
    cleaned = `${cleaned}/api/v1`;
  }
  return cleaned;
}

/**
 * Dynamically resolves the API base URL:
 * 1. Checks EXPO_PUBLIC_API_BASE_URL environment variable.
 * 2. Checks Constants.expoConfig?.extra?.apiBaseUrl.
 * 3. Inspects Constants.expoConfig?.hostUri to automatically detect the development
 *    machine's LAN IP when debugging on physical Android/iOS devices.
 * 4. Falls back to 10.0.2.2:8000/api/v1 for the Android Emulator.
 * 5. Falls back to localhost:8000/api/v1 for Web / iOS Simulator.
 */
const resolveApiBaseUrl = (): string => {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    return normalizeApiBaseUrl(envUrl);
  }

  const extraUrl = Constants.expoConfig?.extra?.apiBaseUrl;
  if (extraUrl && typeof extraUrl === 'string' && extraUrl.trim()) {
    return normalizeApiBaseUrl(extraUrl);
  }

  // Dynamic LAN detection via Expo packager host URI
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost;
  if (hostUri && typeof hostUri === 'string') {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
      return normalizeApiBaseUrl(`http://${hostIp}:8000/api/v1`);
    }
  }

  if (Platform.OS === 'android') {
    // Android emulator standard loopback to host PC
    return 'http://10.0.2.2:8000/api/v1';
  }

  return 'http://localhost:8000/api/v1';
};

const extra = Constants.expoConfig?.extra ?? {};

export const ENV: MobileEnv = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '',
  apiBaseUrl: resolveApiBaseUrl(),
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY || extra.posthogKey || '',
  posthogHost:
    process.env.EXPO_PUBLIC_POSTHOG_HOST || extra.posthogHost || 'https://app.posthog.com',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN || extra.sentryDsn || '',
};

export const isTelemetryEnabled = (): boolean => Boolean(ENV.posthogKey.trim());
export const isSentryEnabled = (): boolean => Boolean(ENV.sentryDsn.trim());

// Startup diagnostics (NO secrets logged)
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  console.log(`[Artifex Config] API Base URL: ${ENV.apiBaseUrl} | Platform: ${Platform.OS} | Sentry: ${isSentryEnabled() ? 'configured' : 'disabled'}`);
}
