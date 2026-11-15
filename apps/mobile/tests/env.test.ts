jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {},
  },
}));

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
  },
}));

import { ENV, isTelemetryEnabled, isSentryEnabled } from '../src/config/env';

describe('Mobile Environment & Config', () => {
  it('should expose defined environment variables', () => {
    expect(ENV).toBeDefined();
    expect(typeof ENV.apiBaseUrl).toBe('string');
    expect(typeof ENV.supabaseUrl).toBe('string');
  });

  it('should have telemetry disabled when empty', () => {
    if (!process.env.EXPO_PUBLIC_POSTHOG_KEY) {
      expect(isTelemetryEnabled()).toBe(false);
    }
  });

  it('should have sentry disabled when empty', () => {
    if (!process.env.EXPO_PUBLIC_SENTRY_DSN) {
      expect(isSentryEnabled()).toBe(false);
    }
  });
});
