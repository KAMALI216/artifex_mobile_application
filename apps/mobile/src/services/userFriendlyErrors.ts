import { Alert, Platform } from 'react-native';

/**
 * Common technical-to-user-friendly error mapping dictionary.
 */
const ERROR_MAPPINGS: Array<{ pattern: RegExp | string; message: string }> = [
  // Network and Connectivity
  {
    pattern: /network request failed|failed to fetch|econnrefused|etimedout|net::err|network error|offline/i,
    message: 'Unable to connect. Please check your internet connection.',
  },
  // Audio & Microphone
  {
    pattern: /only one recording object can be prepared|microphone already active|recording already in progress|already recording/i,
    message: 'Microphone is already in use. Please try again.',
  },
  {
    pattern: /microphone permission denied|permission not granted|user denied audio access|permission denied/i,
    message: 'Please allow microphone access in your phone settings.',
  },
  // Image and Storage Uploads
  {
    pattern: /storage upload error|image upload failed|upload failed|body\.has is not a function|storage bucket/i,
    message: 'Image upload failed. Please try again.',
  },
  // Product & Database Persistence
  {
    pattern: /product save failed|failed to create product record|failed to save product in database|duplicate key|violates foreign key/i,
    message: "We couldn't save your product. Your entered details are safe. Please try again.",
  },
  // Authentication & Session
  {
    pattern: /invalid login credentials|invalid email or password|user not found|authentication failure|sign-in failed/i,
    message: 'Sign-in failed. Please check your details and try again.',
  },
  {
    pattern: /jwt expired|token has expired|session expired|invalid refresh token|auth session missing/i,
    message: 'Your session has expired. Please sign in again.',
  },
  // Navigation
  {
    pattern: /go_back was not handled by any navigator|no navigation history|cannot go back/i,
    message: "You're already on the main screen.",
  },
  // AI & Generation
  {
    pattern: /ai generation failed|rate limit exceeded|failed to generate description|openai|fastapi error/i,
    message: "We couldn't generate the description. You can enter it manually.",
  },
];

/**
 * Converts any technical or raw error into an empathetic, human-readable user message.
 */
export function toUserFriendlyMessage(rawError: unknown, fallback?: string): string {
  if (!rawError) {
    return fallback || 'Something went wrong. Please try again.';
  }

  const rawString =
    typeof rawError === 'string'
      ? rawError
      : (rawError as any)?.message || (rawError as any)?.error_description || JSON.stringify(rawError);

  for (const mapping of ERROR_MAPPINGS) {
    if (typeof mapping.pattern === 'string') {
      if (rawString.toLowerCase().includes(mapping.pattern.toLowerCase())) {
        return mapping.message;
      }
    } else if (mapping.pattern.test(rawString)) {
      return mapping.message;
    }
  }

  return fallback || 'Unable to complete the operation. Please try again.';
}

/**
 * Diagnostic logging helper: Logs full stack traces in development only,
 * avoiding internal database or secret leakage in production environments.
 */
export function logDevError(context: string, error: unknown): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.error(`[DEV ERROR] [${context}]:`, error);
  } else {
    // In production, log a sanitized message without leaking db queries or auth tokens
    const msg = (error as any)?.message || String(error);
    const sanitized = msg.replace(/(password|token|secret|key|bearer)=\S+/gi, '$1=***');
    console.warn(`[DIAGNOSTIC] [${context}]: ${sanitized}`);
  }
}

// Global alert deduplication cache
let lastAlertTimestamp = 0;
let lastAlertMessage = '';

/**
 * Displays a clean, user-friendly alert, preventing duplicate alerts for the same failure.
 */
export function showUserFriendlyAlert(
  title: string,
  error: unknown,
  onRetry?: () => void
): void {
  const userMessage = toUserFriendlyMessage(error);
  const now = Date.now();

  // Deduplicate identical error alerts within 1500ms
  if (now - lastAlertTimestamp < 1500 && lastAlertMessage === userMessage) {
    return;
  }

  lastAlertTimestamp = now;
  lastAlertMessage = userMessage;

  // Log technical detail safely for developers
  logDevError(title, error);

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    if (onRetry) {
      const retryChoice = window.confirm(`${title}\n\n${userMessage}\n\nWould you like to try again?`);
      if (retryChoice) {
        onRetry();
      }
    } else {
      window.alert(`${title}\n\n${userMessage}`);
    }
  } else {
    const buttons = onRetry
      ? [
          { text: 'Cancel', style: 'cancel' as const },
          { text: 'Try Again', onPress: onRetry },
        ]
      : [{ text: 'OK' }];

    Alert.alert(title, userMessage, buttons);
  }
}

/**
 * Safely navigates backwards without crashing if there is no previous route on the stack.
 */
export function safeGoBack(router: any, fallbackRoute: string = '/'): void {
  try {
    if (router && typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
    } else if (router && typeof router.replace === 'function') {
      router.replace(fallbackRoute);
    }
  } catch (err) {
    logDevError('safeGoBack', err);
    try {
      if (router && typeof router.replace === 'function') {
        router.replace(fallbackRoute);
      }
    } catch {
      // Ignored
    }
  }
}
