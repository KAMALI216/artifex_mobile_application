import { useAuthStore } from '../stores/authStore';
import { ApiResponse } from '../types/api';
import { ENV } from '../config/env';

const API_BASE_URL = ENV.apiBaseUrl;

export interface RequestOptions extends RequestInit {
  retries?: number;
  backoffMs?: number;
  timeoutMs?: number;
}

function generateRequestId(): string {
  return 'req_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
}

async function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.log(`[Artifex ApiClient] Active Base URL: ${this.baseUrl}`);
    }
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setBaseUrl(newBaseUrl: string) {
    this.baseUrl = newBaseUrl.endsWith('/') ? newBaseUrl.slice(0, -1) : newBaseUrl;
  }

  public resolveUrl(endpoint: string): string {
    if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
      return endpoint;
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;

    // Prevent duplicate '/api/v1/api/v1' when endpoint already contains the prefix
    if (this.baseUrl.endsWith('/api/v1') && cleanEndpoint.startsWith('api/v1/')) {
      return `${this.baseUrl}/${cleanEndpoint.slice(7)}`;
    }

    return `${this.baseUrl}/${cleanEndpoint}`;
  }

  public async request<T>(
    endpoint: string,
    options: RequestOptions = {}
  ): Promise<ApiResponse<T>> {
    const {
      retries = 3,
      backoffMs = 500,
      timeoutMs = 15000,
      headers: customHeaders = {},
      ...restOptions
    } = options;

    const url = this.resolveUrl(endpoint);

    const token = useAuthStore.getState().session?.access_token;
    const requestId = generateRequestId();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Request-ID': requestId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(customHeaders as Record<string, string>),
    };

    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt <= retries) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        if (restOptions.signal) {
          restOptions.signal.addEventListener('abort', () => controller.abort());
        }

        const response = await fetch(url, {
          ...restOptions,
          headers,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        const json = await response.json().catch(() => null);

        if (!response.ok) {
          // If server error 5xx, retry with exponential backoff
          if (response.status >= 500 && attempt < retries) {
            attempt++;
            await wait(backoffMs * Math.pow(2, attempt));
            continue;
          }

          return {
            success: false,
            error: {
              code: `HTTP_${response.status}`,
              message: json?.detail || json?.error?.message || `Request failed with status ${response.status}`,
              details: json,
              timestamp: new Date().toISOString(),
            },
          };
        }

        if (json && typeof json === 'object' && 'success' in json) {
          return json as ApiResponse<T>;
        }

        return { success: true, data: json as T };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // Network failure / timeout - retry
        if (attempt < retries) {
          attempt++;
          await wait(backoffMs * Math.pow(2, attempt));
          continue;
        }
        break;
      }
    }

    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: lastError?.message || 'Unable to connect to Artifex server. Please check internet connection.',
        details: lastError,
        timestamp: new Date().toISOString(),
      },
    };
  }

  public get<T>(endpoint: string, options?: RequestOptions) {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  public post<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public put<T>(endpoint: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public enhanceImage(productId: string, imageId: string, options?: Record<string, unknown>, idempotencyKey?: string) {
    const idemp = idempotencyKey || `enhance_${productId}_${imageId}_${Date.now()}`;
    return this.post<{ job_id: string; status: string; product_id: string; image_id: string; created_at: string; idempotency_key?: string }>(
      '/images/enhance',
      {
        product_id: productId,
        image_id: imageId,
        idempotency_key: idemp,
        options: options || {
          background_style: 'neutral_cream',
          enable_super_res: true,
          max_delta_e: 8.0,
          min_edge_ssim: 0.85,
          min_clip_sim: 0.92,
        },
      },
      {
        headers: {
          'Idempotency-Key': idemp,
        },
      }
    );
  }

  public getAiJob(jobId: string) {
    return this.get<{
      id: string;
      job_type: string;
      status: string;
      progress: number;
      payload: Record<string, unknown>;
      result: Record<string, unknown>;
      error_message?: string;
      created_at: string;
      updated_at?: string;
    }>(`/ai-jobs/${jobId}`);
  }

  public generateProductDescription(data: {
    name: string;
    category?: string;
    materials?: string;
    dimensions?: string;
    price?: number;
    notes?: string;
  }) {
    return this.post<{
      title: string;
      description: string;
      tags: string[];
      provider: string;
      model: string;
      is_fallback: boolean;
    }>('/ai/product-description', data);
  }

  public improveDescription(description: string, language: string = 'en') {
    return this.post<{
      improved_description: string;
      provider: string;
      model: string;
      is_fallback: boolean;
    }>('/ai/improve-description', { description, language });
  }

  public translateText(text: string, sourceLanguage: string = 'en', targetLanguage: string = 'hi') {
    return this.post<{
      translated_text: string;
      source_language: string;
      target_language: string;
      provider: string;
      is_fallback: boolean;
    }>('/ai/translate', { text, source_language: sourceLanguage, target_language: targetLanguage });
  }

  public askArtifex(question: string, preferredLanguage: string = 'en') {
    return this.post<{
      answer: string;
      metrics: {
        products_count: number;
        low_stock_count: number;
        pending_orders_count: number;
        completed_orders_count: number;
        total_revenue: number;
        today_revenue: number;
      };
      language: string;
      provider: string;
    }>('/ai/ask-artifex', { question, preferred_language: preferredLanguage });
  }

  public photoToRfq(imageBase64: string, mimeType: string = 'image/jpeg') {
    return this.post<{
      craft_type: string;
      title: string;
      material: string;
      estimated_dimensions: string;
      shape: string;
      color: string;
      patterns: string;
      finishing_style: string;
      specifications: string;
      estimated_budget_unit: number;
      estimated_lead_time_days: number;
      confidence: number;
    }>('/ai/photo-to-rfq', { image_base64: imageBase64, mime_type: mimeType });
  }

  public getCooperativeGroups(craftType?: string) {
    const q = craftType ? `?craft_type=${encodeURIComponent(craftType)}` : '';
    return this.get<any[]>(`/cooperative/groups${q}`);
  }

  public getCooperativeOrders() {
    return this.get<any[]>('/cooperative/orders');
  }

  public createCooperativeOrder(data: {
    title: string;
    craft_type: string;
    total_qty: number;
    target_price_unit: number;
    delivery_date: string;
    group_id?: string;
    rfq_id?: string;
    specs?: Record<string, any>;
  }) {
    return this.post<any>('/cooperative/orders', data);
  }

  public getArtisanCooperativeOpportunities() {
    return this.get<any[]>('/cooperative/artisan/opportunities');
  }

  public respondToCooperativeShare(shareId: string, action: 'accept' | 'reject', acceptedQty?: number, notes?: string) {
    return this.post<any>(`/cooperative/artisan/shares/${shareId}/respond`, {
      action,
      accepted_qty: acceptedQty,
      notes,
    });
  }

  public updateShareProgress(shareId: string, progressPct: number, notes?: string) {
    return this.post<any>(`/cooperative/artisan/shares/${shareId}/progress`, {
      progress_pct: progressPct,
      notes,
    });
  }

  public getAiHealth() {
    return this.get<{
      status: string;
      gemini: Record<string, unknown>;
      opencode: Record<string, unknown>;
      image_studio: Record<string, unknown>;
      speech_asr: Record<string, unknown>;
    }>('/ai/health');
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
