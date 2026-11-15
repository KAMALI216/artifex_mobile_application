
import { useAuthStore } from '../stores/authStore';

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || '';
const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY || '';
const POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://app.posthog.com';

interface SentryClient {
  init: (options: {
    dsn: string;
    release?: string;
    enableAutoSessionTracking?: boolean;
  }) => void;

  captureException: (
    error: unknown,
    context?: { extra?: Record<string, unknown> }
  ) => void;
}

interface PostHogClient {
  init: (key: string, options: { host?: string }) => void;

  screen: (
    screenName: string,
    properties?: Record<string, unknown>
  ) => void;

  capture: (
    eventName: string,
    properties?: Record<string, unknown>
  ) => void;
}

/**
 * Optional monitoring SDK loader.
 *
 * Sentry and PostHog are not currently installed.
 * Return null to keep Expo Metro bundling compatible.
 */
function loadModule<T>(_name: string): T | null {
  return null;
}

class ObservabilityService {
  private sentryInstance: SentryClient | null = null;
  private posthogInstance: PostHogClient | null = null;

  constructor() {
    this.init();
  }

  public init(): void {
    // Initialize Sentry only when its SDK is available.
    if (SENTRY_DSN.trim() !== '') {
      const sentry = loadModule<SentryClient>(
        '@sentry/react-native'
      );

      if (sentry && typeof sentry.init === 'function') {
        try {
          sentry.init({
            dsn: SENTRY_DSN,
            release:
              process.env.EXPO_PUBLIC_SENTRY_RELEASE ||
              'artifex-mobile@1.0.0',
            enableAutoSessionTracking: true,
          });

          this.sentryInstance = sentry;
        } catch (error) {
          this.sentryInstance = null;
          console.warn('Sentry initialization failed:', error);
        }
      }
    }

    // Initialize PostHog only when its SDK is available.
    if (POSTHOG_KEY.trim() !== '') {
      const posthog = loadModule<PostHogClient>(
        'posthog-react-native'
      );

      if (posthog && typeof posthog.init === 'function') {
        try {
          posthog.init(POSTHOG_KEY, {
            host: POSTHOG_HOST,
          });

          this.posthogInstance = posthog;
        } catch (error) {
          this.posthogInstance = null;
          console.warn('PostHog initialization failed:', error);
        }
      }
    }
  }

  public trackScreen(
    screenName: string,
    properties: Record<string, unknown> = {}
  ): void {
    const profile = useAuthStore.getState().profile;

    // Respect user's analytics privacy preference.
    if (profile?.analytics_opt_out) {
      return;
    }

    if (
      this.posthogInstance &&
      typeof this.posthogInstance.screen === 'function'
    ) {
      try {
        this.posthogInstance.screen(screenName, properties);
      } catch {
        // Suppress analytics dispatch failure.
      }
    }
  }

  public captureEvent(
    eventName: string,
    properties: Record<string, unknown> = {}
  ): void {
    const profile = useAuthStore.getState().profile;

    if (profile?.analytics_opt_out) {
      return;
    }

    if (
      this.posthogInstance &&
      typeof this.posthogInstance.capture === 'function'
    ) {
      try {
        this.posthogInstance.capture(eventName, properties);
      } catch {
        // Suppress analytics dispatch failure.
      }
    }
  }

  public captureException(
    error: unknown,
    context: Record<string, unknown> = {}
  ): void {
    if (
      this.sentryInstance &&
      typeof this.sentryInstance.captureException === 'function'
    ) {
      try {
        this.sentryInstance.captureException(error, {
          extra: context,
        });
      } catch {
        // Suppress Sentry dispatch failure.
      }
    }
  }
}

export const observability = new ObservabilityService();
export const observabilityService = observability;
