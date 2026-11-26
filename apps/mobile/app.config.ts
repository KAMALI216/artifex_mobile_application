
import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,

  name: 'Artifex',
  slug: 'artifex-mobile-v2',
  owner: 'luma_216',
  version: '1.0.0',

  runtimeVersion: '1.0.0',

  orientation: 'portrait',
  scheme: 'artifex',
  userInterfaceStyle: 'automatic',
  jsEngine: 'hermes',
  primaryColor: '#C2410C',

  icon: './assets/icon.png',

  splash: {
    image: './assets/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#FAF6EE',
  },
  updates: {
    url: 'https://u.expo.dev/5f649b2c-7ea6-42b6-b856-2a989531d228',
    enabled: true,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
  },
  assetBundlePatterns: ['**/*'],

  ios: {
    supportsTablet: true,
    bundleIdentifier: 'org.artifex.mobile',
    jsEngine: 'hermes',
  },

  android: {
    package: 'org.artifex.mobile',
    jsEngine: 'hermes',

    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#FAF6EE',
    },

    intentFilters: [
      {
        action: 'VIEW',
        data: [
          { scheme: 'artifex' },
          {
            scheme: 'https',
            host: 'artifex.org',
            pathPrefix: '/product',
          },
          {
            scheme: 'https',
            host: 'artifex.org',
            pathPrefix: '/order',
          },
          {
            scheme: 'https',
            host: 'artifex.org',
            pathPrefix: '/rfq',
          },
          {
            scheme: 'https',
            host: 'app.artifex.org',
          },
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
    supabaseUrl:
      process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',

    supabaseAnonKey:
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',

    apiBaseUrl:
      process.env.EXPO_PUBLIC_API_BASE_URL ??
      'http://10.208.57.94:8000',

    posthogKey:
      process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',

    posthogHost:
      process.env.EXPO_PUBLIC_POSTHOG_HOST ??
      'https://app.posthog.com',

    sentryDsn:
      process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',

    eas: {
      projectId: '5f649b2c-7ea6-42b6-b856-2a989531d228',
    },
  },
});
