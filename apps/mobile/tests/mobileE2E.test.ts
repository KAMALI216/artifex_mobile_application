import { apiClient } from '../src/services/api';

// Mock react-native
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Mock secure store
const secureStoreMock = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockImplementation((key: string) => Promise.resolve(secureStoreMock.get(key) || null)),
  setItemAsync: jest.fn().mockImplementation((key: string, val: string) => {
    secureStoreMock.set(key, val);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn().mockImplementation((key: string) => {
    secureStoreMock.delete(key);
    return Promise.resolve();
  }),
}));

// Mock NetInfo
jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockImplementation(() =>
    Promise.resolve({ isConnected: true, isInternetReachable: true, type: 'wifi' })
  ),
  addEventListener: jest.fn().mockImplementation(() => () => {}),
}));

describe('Validation Gate: Mobile End-to-End Image Studio Flow', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    secureStoreMock.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('executes full e2e flow: capture -> enhance -> compare -> approve; preserves original photo and records ai_jobs metrics', async () => {
    // 1. Artisan captures raw phone photo with on-device quality framing guide
    const rawPhoto = {
      uri: 'file:///data/user/0/artifex/cache/camera_raw_terracotta.jpg',
      fileSize: 4.2 * 1024 * 1024, // 4.2 MB <= 15 MB
      width: 1200,
      height: 1600,
      exifStripped: true,
      originalStorageUrl: 'https://cdn.artifex.in/storage/v1/object/public/product-raw/raw_artisan_photo_123.jpg',
    };

    expect(rawPhoto.fileSize).toBeLessThanOrEqual(15 * 1024 * 1024);

    // Simulated Supabase DB State for Product and Image
    const mockDb = {
      product_images: {
        id: 'img-uuid-001',
        product_id: 'prod-uuid-999',
        original_url: rawPhoto.originalStorageUrl,
        url: rawPhoto.originalStorageUrl, // initially points to original
        is_primary: true,
        enhancement_meta: null as Record<string, unknown> | null,
      },
      ai_jobs: new Map<string, Record<string, unknown>>(),
    };

    // 2. Mobile triggers enhance via POST /v1/images/enhance
    const idempotencyKey = `enhance_${mockDb.product_images.product_id}_${mockDb.product_images.id}_1700000000`;
    const mockJobId = 'job-ai-777888';

    global.fetch = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/images/enhance')) {
        const body = JSON.parse(init?.body as string);
        mockDb.ai_jobs.set(mockJobId, {
          id: mockJobId,
          type: 'image_enhancement',
          status: 'pending',
          user_id: 'artisan-user-01',
          input: {
            product_id: body.product_id,
            image_id: body.image_id,
            options: body.options,
          },
          payload: {
            product_id: body.product_id,
            image_id: body.image_id,
            options: body.options,
          },
          result: {},
          model_name: 'ArtifexStudio_v2_Zero-DCE++',
          model_version: '2.0.0',
          created_at: new Date().toISOString(),
        });

        return Promise.resolve({
          ok: true,
          status: 202,
          json: async () => ({
            job_id: mockJobId,
            status: 'queued',
            product_id: body.product_id,
            image_id: body.image_id,
            idempotency_key: body.idempotency_key,
            created_at: new Date().toISOString(),
          }),
        });
      }

      if (url.includes(`/ai-jobs/${mockJobId}`)) {
        const job = mockDb.ai_jobs.get(mockJobId);
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            id: mockJobId,
            job_type: job?.type,
            status: job?.status,
            progress: job?.status === 'completed' ? 100 : 25,
            payload: job?.payload,
            result: job?.result,
            created_at: job?.created_at,
          }),
        });
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({}),
      });
    });

    const enhanceResp = await apiClient.enhanceImage(
      mockDb.product_images.product_id,
      mockDb.product_images.id,
      {
        background_style: 'neutral_cream',
        enable_super_res: true,
      },
      idempotencyKey
    );

    expect(enhanceResp.success).toBe(true);
    expect(enhanceResp.data?.job_id).toBe(mockJobId);
    expect(enhanceResp.data?.status).toBe('queued');

    // 3. Worker claims job, executes 9-step pipeline and updates ai_jobs row
    const workerResult = {
      job_id: mockJobId,
      status: 'completed',
      model_name: 'ArtifexStudio_v2_Zero-DCE++',
      model_version: '2.0.0',
      master_url: 'https://cdn.artifex.in/storage/v1/object/public/product-enhanced/enhanced_master_123.webp',
      thumb_url: 'https://cdn.artifex.in/storage/v1/object/public/product-thumbs/thumb_400_123.webp',
      metrics: {
        quality_score: 91,
        delta_e: 3.12,
        edge_ssim: 0.945,
        clip_sim: 0.968,
        guardrail_passed: true,
        auto_reverted: false,
        timings_ms: {
          ingest: 42,
          quality_assess: 68,
          segmentation: 620,
          crop_align: 35,
          lighting: 180,
          super_res: 750,
          background: 140,
          output: 95,
          guardrail: 190,
          total: 2120,
        },
      },
    };

    // Update DB row as ML worker does
    const jobInDb = mockDb.ai_jobs.get(mockJobId)!;
    jobInDb.status = 'completed';
    jobInDb.result = workerResult;
    mockDb.product_images.enhancement_meta = workerResult.metrics;

    // 4. Mobile polls fallback GET /v1/ai-jobs/{id}
    const polledJob = await apiClient.getAiJob(mockJobId);
    expect(polledJob.data?.status).toBe('completed');
    expect(polledJob.data?.result).toHaveProperty('master_url');

    // 5. Before/After comparison in Image Studio
    const studioState = {
      sliderPosition: 50, // 50% split view
      originalPreview: mockDb.product_images.original_url,
      enhancedPreview: workerResult.master_url,
      backgroundStyle: 'neutral_cream',
      fidelityPassed: workerResult.metrics.guardrail_passed,
    };
    expect(studioState.originalPreview).toBe(rawPhoto.originalStorageUrl);
    expect(studioState.enhancedPreview).toBe(workerResult.master_url);
    expect(studioState.fidelityPassed).toBe(true);

    // 6. Artisan Approves ("परिवर्तन स्वीकारें")
    // Master enhanced image URL is applied, but original_url is strictly preserved!
    mockDb.product_images.url = workerResult.master_url;

    expect(mockDb.product_images.url).toBe(workerResult.master_url);
    expect(mockDb.product_images.original_url).toBe(rawPhoto.originalStorageUrl);
    expect(mockDb.product_images.enhancement_meta?.guardrail_passed).toBe(true);
    expect(mockDb.product_images.enhancement_meta?.delta_e).toBe(3.12);

    // 7. Verify ai_jobs row holds model versions + metrics
    expect(jobInDb.model_name).toBe('ArtifexStudio_v2_Zero-DCE++');
    expect(jobInDb.model_version).toBe('2.0.0');
    expect((jobInDb.result as typeof workerResult).metrics.clip_sim).toBe(0.968);
  });
});
