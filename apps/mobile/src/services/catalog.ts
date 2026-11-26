/**
 * Catalog & Marketplace Service for Mobile Client.
 * Connects to Phase 7 API endpoints with offline draft persistence and outbox queuing.
 */

import { appStorage } from './appStorage';
import { secureStorage } from './secureStorage';
import { apiClient } from './api';
import { useOutboxStore } from './outbox';

export interface LocalDraftState {
  productId?: string;
  step: 'capture' | 'voice' | 'pricing' | 'review';
  photos: Array<{ id: string; uri: string; isPrimary: boolean; status: string }>;
  transcript: string;
  titles: Record<string, string>;
  descriptions: Record<string, string>;
  craftStories?: Record<string, string>;
  materials: string[];
  technique?: string;
  price: number;
  moq: number;
  stockQty: number;
  leadTimeDays: number;
  activeLanguageTab: string;
  fieldAcceptance: Record<string, boolean>;
  updatedAt: string;
}

const LOCAL_DRAFT_KEY = 'artifex_persistent_product_draft_v1';

export const catalogService = {
  /**
   * Saves product draft state locally to survive app-kill or crashes.
   * Uses non-sensitive appStorage to avoid SecureStore 2048-byte limit warnings.
   */
  async saveLocalDraft(draft: LocalDraftState): Promise<void> {
    try {
      const serialized = JSON.stringify(draft);
      await appStorage.setItem(LOCAL_DRAFT_KEY, serialized);
    } catch {
      // Ignore storage errors gracefully
    }
  },

  /**
   * Retrieves saved draft if available.
   * Checks appStorage first, with legacy fallback to secureStorage for seamless migration.
   */
  async loadLocalDraft(): Promise<LocalDraftState | null> {
    try {
      let serialized = await appStorage.getItem(LOCAL_DRAFT_KEY);
      if (!serialized) {
        serialized = await secureStorage.getItem(LOCAL_DRAFT_KEY);
        if (serialized) {
          // Migrate to appStorage and clean up secureStorage
          await appStorage.setItem(LOCAL_DRAFT_KEY, serialized);
          await secureStorage.deleteItem(LOCAL_DRAFT_KEY).catch(() => {});
        }
      }
      return serialized ? JSON.parse(serialized) : null;
    } catch {
      return null;
    }
  },

  /**
   * Clears saved draft after successful publication.
   */
  async clearLocalDraft(): Promise<void> {
    try {
      await appStorage.deleteItem(LOCAL_DRAFT_KEY);
      await secureStorage.deleteItem(LOCAL_DRAFT_KEY).catch(() => {});
    } catch {
      // Ignore
    }
  },

  /**
   * Calculates completeness percentage (0-100%) based on filled attributes.
   */
  calculateCompleteness(draft: Partial<LocalDraftState>): number {
    let score = 0;
    if (draft.photos && draft.photos.length > 0) score += 25;
    if (draft.transcript && draft.transcript.trim().length > 10) score += 20;
    if (draft.titles && (draft.titles.en || draft.titles.hi)) score += 20;
    if (draft.descriptions && (draft.descriptions.en || draft.descriptions.hi)) score += 15;
    if (draft.price && draft.price > 0) score += 10;
    if (draft.materials && draft.materials.length > 0) score += 10;
    return Math.min(100, score);
  },

  /**
   * Approve & Publish product draft.
   */
  async publishProduct(productId: string, payload: { final_price?: number; stock_qty?: number; moq?: number }) {
    try {
      const res = await apiClient.request<any>(`/catalog/products/${productId}/publish`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await this.clearLocalDraft();
      return res;
    } catch (err) {
      // Offline fallback: enqueue to outbox
      useOutboxStore.getState().enqueue({
        table: 'products',
        recordId: productId,
        action: 'update',
        payload: { ...payload, status: 'published', published_at: new Date().toISOString() },
      });
      await this.clearLocalDraft();
      return { success: true, data: { status: 'published', queued_offline: true } };
    }
  },

  /**
   * Hybrid Search API call.
   */
  async searchProducts(params: {
    q?: string;
    category_id?: string;
    state?: string;
    materials?: string;
    min_price?: number;
    max_price?: number;
    moq?: number;
    technique?: string;
    lead_time_days?: number;
    gi_certified?: boolean;
    sort?: string;
    image_base64?: string;
    page?: number;
    page_size?: number;
  }) {
    const queryParts: string[] = [];
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        queryParts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
      }
    });
    const queryString = queryParts.length ? `?${queryParts.join('&')}` : '';
    return apiClient.request<any>(`/catalog/search${queryString}`);
  },

  /**
   * Autocomplete search terms.
   */
  async getSearchSuggestions(q: string) {
    return apiClient.request<{ query: string; suggestions: string[] }>(
      `/catalog/suggestions?q=${encodeURIComponent(q)}`
    );
  },

  /**
   * Compare up to 3 products side by side.
   */
  async compareProducts(productIds: string[]) {
    return apiClient.request<any>(
      `/catalog/compare?ids=${productIds.slice(0, 3).join(',')}`
    );
  },

  /**
   * Generates WhatsApp share card metadata & QR code.
   */
  async getShareCard(productId: string) {
    return apiClient.request<any>(`/catalog/products/${productId}/share`);
  },

  /**
   * Active schemes, exhibitions, and marketplace opportunities.
   */
  async getOpportunities() {
    return apiClient.request<any[]>(`/catalog/opportunities`);
  },
};
