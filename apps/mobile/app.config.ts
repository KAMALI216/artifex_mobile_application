
import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Artifex',
  slug: 'artifex',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'artifex',
  userInterfaceStyle: 'automatic',
  jsEngine: 'hermes',
  primaryColor: '#D97706',

  assetBundlePatterns: ['**/*'],

  ios: {
    supportsTablet: true,
    bundleIdentifier: 'org.artifex.mobile',
    jsEngine: 'hermes',
  },

  android: {
    package: 'org.artifex.mobile',
    jsEngine: 'hermes',
    intentFilters: [
      {
        action: 'VIEW',
        data: [
          { scheme: 'artifex' },
          { scheme: 'https', host: 'artifex.org', pathPrefix: '/product' },
          { scheme: 'https', host: 'artifex.org', pathPrefix: '/order' },
          { scheme: 'https', host: 'artifex.org', pathPrefix: '/rfq' },
          { scheme: 'https', host: 'app.artifex.org' },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    permissions: [
      'CAMERA',
      'RECORD_AUDIO',
      'READ_EXTERNAL_STORAGE',
      'WRITE_EXTERNAL_STORAGE',
    ],
  },

  plugins: [
    'expo-router',
    [
      'expo-camera',
      {
        cameraPermission:
          'Artifex needs camera access to photograph your handmade craft items with high fidelity.',
      },
    ],
    [
      'expo-av',
      {
        microphonePermission:
          'Artifex needs microphone access so you can describe your craft by voice in your own language.',
      },
    ],
  ],

  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
    apiBaseUrl:
      process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.208.57.94:8000',
    posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
    posthogHost:
      process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://app.posthog.com',
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',

    eas: {
      projectId: 'd7e4332c-dcbc-476c-8f1d-5bbd61640d0a',
    },
  },
});
