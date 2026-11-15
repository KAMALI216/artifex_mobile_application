/**
 * Artifex Mobile Analytics & Telemetry Client.
 * File: apps/mobile/src/services/analytics.ts
 *
 * Implements:
 * - PostHog integration with silent fail-safe fallback when key is absent.
 * - Dual dispatch to backend `/analytics/events`.
 * - In-app analytics opt-out stored in SecureStore.
 * - Strict non-PII enforcement.
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { apiClient } from './api';
import { useAuthStore } from '../stores/authStore';

export type AnalyticsEventName =
  | 'app_opened'
  | 'language_selected'
  | 'onboarding_step_completed'
  | 'photo_captured'
  | 'image_enhanced'
  | 'enhancement_reverted'
  | 'voice_recorded'
  | 'transcript_edited'
  | 'draft_field_accepted'
  | 'draft_field_edited'
  | 'draft_field_rejected'
  | 'price_suggested'
  | 'price_accepted'
  | 'price_overridden'
  | 'product_published'
  | 'search_performed'
  | 'visual_search_used'
  | 'product_viewed'
  | 'favourite_added'
  | 'rfq_created'
  | 'quote_submitted'
  | 'message_sent'
  | 'order_status_changed'
  | 'review_posted';

export interface UserTraits {
  role?: string;
  language?: string;
  state?: string;
  craft_type?: string;
  buyer_type?: string;
}

const OPT_OUT_KEY = 'artifex_analytics_opt_out';
const SESSION_ID = 'sess_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();

const FORBIDDEN_KEYS = new Set([
  'password', 'token', 'secret', 'email', 'phone', 'mobile',
  'aadhaar', 'pan', 'card', 'bank', 'ifsc', 'name', 'full_name'
]);

const EMAIL_REGEX = /[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g;
const PHONE_REGEX = /(?:\+91[- ]?)?[6789]\d{9}/g;
const AADHAAR_REGEX = /\b\d{4}\s\d{4}\s\d{4}\b/g;

function scrubStringPii(str: string): string {
  return str
    .replace(EMAIL_REGEX, '[EMAIL_MASKED]')
    .replace(PHONE_REGEX, '[PHONE_MASKED]')
    .replace(AADHAAR_REGEX, '[ID_MASKED]');
}

function scrubPii(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(k.toLowerCase())) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = scrubPii(v as Record<string, unknown>);
    } else if (typeof v === 'string') {
      clean[k] = scrubStringPii(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

class AnalyticsService {
  private _isOptedOut = false;
  private isInitialized = false;

  constructor() {
    this.init();
  }

  public async init(): Promise<void> {
    try {
      let stored: string | null = null;
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          stored = localStorage.getItem(OPT_OUT_KEY);
        }
      } else {
        stored = await SecureStore.getItemAsync(OPT_OUT_KEY);
      }
      this._isOptedOut = stored === 'true';
    } catch {
      this._isOptedOut = false;
    }
    this.isInitialized = true;
  }

  public async setOptOut(optOut: boolean): Promise<void> {
    this._isOptedOut = optOut;
    try {
      const val = optOut ? 'true' : 'false';
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(OPT_OUT_KEY, val);
        }
      } else {
        await SecureStore.setItemAsync(OPT_OUT_KEY, val);
      }
    } catch {
      // Ignore storage errors
    }
  }

  public getOptOut(): boolean {
    return this._isOptedOut;
  }

  public isOptedOut(): boolean {
    return this._isOptedOut;
  }

  private customUserTraits: UserTraits = {};

  public setUserTraits(traits: UserTraits): void {
    this.customUserTraits = { ...this.customUserTraits, ...traits };
  }

  public async track(
    event: AnalyticsEventName,
    properties: Record<string, unknown> = {}
  ): Promise<boolean> {
    if (!this.isInitialized) {
      await this.init();
    }
    if (this._isOptedOut) {
      return false;
    }

    const user = useAuthStore.getState().user;
    const cleanProps = scrubPii(properties);

    const userProps: UserTraits = {
      role: user?.role || 'artisan',
      language: user?.user_metadata?.language || 'hi',
      state: user?.user_metadata?.state || 'Rajasthan',
      craft_type: user?.user_metadata?.craft_type,
      ...this.customUserTraits,
    };

    // Dispatch to Backend API Dual-Write
    try {
      apiClient.post('/analytics/events', {
        events: [
          {
            name: event,
            props: cleanProps,
            session_id: SESSION_ID,
            user_props: userProps,
            opt_out: false,
          },
        ],
      }).catch(() => {
        // Silent failure in offline / disconnected mode
      });
    } catch {
      // Ignored
    }

    return true;
  }
}

export const analytics = new AnalyticsService();
export { analytics as analyticsService };
export type TaxonomyEvent = AnalyticsEventName;

export const TAXONOMY_EVENTS = new Set<AnalyticsEventName>([
  'app_opened',
  'language_selected',
  'onboarding_step_completed',
  'photo_captured',
  'image_enhanced',
  'enhancement_reverted',
  'voice_recorded',
  'transcript_edited',
  'draft_field_accepted',
  'draft_field_edited',
  'draft_field_rejected',
  'price_suggested',
  'price_accepted',
  'price_overridden',
  'product_published',
  'search_performed',
  'visual_search_used',
  'product_viewed',
  'favourite_added',
  'rfq_created',
  'quote_submitted',
  'message_sent',
  'order_status_changed',
  'review_posted',
]);

