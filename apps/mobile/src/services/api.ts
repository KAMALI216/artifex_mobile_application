import { useAuthStore } from '../stores/authStore';
import { ApiResponse } from '../types/api';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8000/api/v1';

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

    const url = endpoint.startsWith('http')
      ? endpoint
      : `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;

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
}

export const apiClient = new ApiClient(API_BASE_URL);
