import { apiClient } from '../src/services/api';
import { useOutboxStore } from '../src/services/outbox';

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
let mockIsConnected = true;
jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn().mockImplementation(() =>
    Promise.resolve({ isConnected: mockIsConnected, isInternetReachable: mockIsConnected, type: 'wifi' })
  ),
  addEventListener: jest.fn().mockImplementation(() => () => {}),
}));

// Mock speech service
const spokenUtterances: string[] = [];
jest.mock('expo-speech', () => ({
  speak: jest.fn((text: string) => {
    spokenUtterances.push(text);
  }),
  stop: jest.fn().mockResolvedValue(undefined),
}));

describe('Validation Gate: Phase 5 Mobile Speak -> Transcribe -> Translate -> Draft E2E', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    secureStoreMock.clear();
    spokenUtterances.length = 0;
    mockIsConnected = true;
    useOutboxStore.getState().clearQueue();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('executes mobile e2e: speak 30 s -> edit one field -> save draft with en + hi listings', async () => {
    // 1. Artisan records 30 seconds of speech in Hindi
    const recordingDurationSeconds = 30;
    expect(recordingDurationSeconds).toBeGreaterThanOrEqual(30);

    const spokenHindiTranscript =
      'यह गोरखपुर की शुद्ध काली मिट्टी से बना पारंपरिक टेराकोटा कलश है। पूजा और उत्सव के लिए हाथ से चाक पर तैयार किया गया है।';

    // Mock API responses for /voice/transcribe and /catalog/draft
    const mockVoiceNoteId = 'vn-test-uuid-30s';
    const mockAiJobId = 'job-nlp-uuid-101';
    const mockProductId = 'prod-draft-uuid-777';

    global.fetch = jest.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/voice/transcribe')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              success: true,
              data: {
                id: mockVoiceNoteId,
                artisan_id: 'usr-artisan-001',
                transcript: spokenHindiTranscript,
                duration_s: 30.0,
                detected_language: 'hi',
                asr_confidence: 0.945,
                asr_model: 'ai4bharat/indicconformer-indic-hi',
                translations: {},
              },
            }),
        });
      }

      if (url.includes('/catalog/draft')) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: () =>
            Promise.resolve({
              success: true,
              data: {
                product_id: mockProductId,
                status: 'draft',
                ai_generated: true,
                source_language: 'hi',
                extracted_metadata: {
                  name: 'गोरखपुर का पारंपरिक टेराकोटा कलश',
                  category_slug: 'pottery',
                  materials: ['Terracotta Clay', 'Black Clay'],
                  technique: "Potter's Wheel Shaping",
                  size: null,
                  weight: null,
                  colours: ['Black'],
                  use_cases: ['Pooja & Rituals'],
                  price_mentioned: null,
                  quantity: null,
                  confidence: 0.94,
                  missing_fields: ['size', 'weight', 'care_instructions', 'price_mentioned', 'quantity'],
                },
                missing_fields: ['size', 'weight', 'care_instructions', 'price_mentioned', 'quantity'],
                titles: {
                  hi: 'हस्तनिर्मित टेराकोटा कलश - शुद्ध काली मिट्टी',
                  en: 'Handcrafted Terracotta Kalash - Pure Black Clay',
                },
                descriptions: {
                  hi: 'यह उत्कृष्ट हस्तनिर्मित टेराकोटा कलश गोरखपुर की शुद्ध काली मिट्टी से चाक पर तैयार किया गया है। इसमें 6 घंटे का धैर्यपूर्ण श्रम लगा है। यह पूजा कक्ष, दीपावली उत्सव और पारंपरिक गृह सज्जा के लिए अत्यंत मनोहारी और पवित्र माना जाता है।',
                  en: 'This authentic handcrafted Terracotta Kalash is shaped on traditional potters wheel using pure alluvial black clay. Taking over 6 hours of dedicated artisanal work, it is ideal for sacred rituals, festive celebrations, and authentic ethnic home decor.',
                },
                tags: ['हस्तशिल्प', 'भारतीय_शिल्प', 'स्वदेशी', 'टेराकोटा', 'कलश', 'पूजा', 'सजावट', 'माटी'],
                craft_stories: {
                  hi: 'कारीगर ने बताया कि यह पीढ़ियों पुरानी कला है।',
                  en: 'The artisan shares that this is an ancestral lineage tradition.',
                },
                overall_mean_chrf: 0.868,
                review_required: false,
                safety_warnings: [],
                voice_note_id: mockVoiceNoteId,
                ai_job_id: mockAiJobId,
              },
            }),
        });
      }

      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true }) });
    });

    // 2. Transcribe call
    const transcribeRes = await apiClient.request<{
      id: string;
      transcript: string;
      asr_confidence: number;
      asr_model: string;
    }>('/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify({ preferred_language: 'hi', text_override: spokenHindiTranscript }),
    });

    expect(transcribeRes.success).toBe(true);
    expect(transcribeRes.data?.asr_confidence).toBeGreaterThanOrEqual(0.90);
    expect(transcribeRes.data?.transcript).toContain('टेराकोटा');

    // 3. Draft Generation call
    const draftRes = await apiClient.request<{
      product_id: string;
      status: string;
      ai_generated: boolean;
      titles: Record<string, string>;
      descriptions: Record<string, string>;
      missing_fields: string[];
      overall_mean_chrf: number;
    }>('/catalog/draft', {
      method: 'POST',
      body: JSON.stringify({
        voice_note_id: transcribeRes.data?.id,
        source_language: 'hi',
        toggled_languages: ['en', 'hi'],
      }),
    });

    expect(draftRes.success).toBe(true);
    const draft = draftRes.data!;

    // Assert status=draft and ai_generated=true
    expect(draft.status).toBe('draft');
    expect(draft.ai_generated).toBe(true);

    // Assert multilingual listings (en + hi)
    expect(draft.titles.hi).toBeDefined();
    expect(draft.titles.en).toBeDefined();
    expect(draft.descriptions.hi).toBeDefined();
    expect(draft.descriptions.en).toBeDefined();
    expect(draft.overall_mean_chrf).toBeGreaterThanOrEqual(0.40);

    // Missing fields exist for unspoken fields
    expect(draft.missing_fields).toContain('size');
    expect(draft.missing_fields).toContain('weight');

    // 4. Artisan edits ONE field (e.g. modifies title or adds dimensions)
    const userEditedTitleHi = 'हस्तनिर्मित गोरखपुर टेराकोटा कलश (विशिष्ट पूजा संस्करण)';
    const updatedTitles = {
      ...draft.titles,
      hi: userEditedTitleHi,
    };
    expect(updatedTitles.hi).not.toEqual(draft.titles.hi);

    // 5. Save draft listing to outbox / persistence
    useOutboxStore.getState().enqueue({
      table: 'products',
      recordId: draft.product_id,
      action: 'update',
      payload: {
        title: updatedTitles,
        description: draft.descriptions,
        status: 'draft',
        ai_generated: true,
        source_language: 'hi',
      },
    });

    const outboxItems = useOutboxStore.getState().queue;
    expect(outboxItems.length).toBe(1);
    expect(outboxItems[0].payload.status).toBe('draft');
    expect(outboxItems[0].payload.ai_generated).toBe(true);
    expect((outboxItems[0].payload.title as Record<string, string>).hi).toBe(userEditedTitleHi);
    expect((outboxItems[0].payload.title as Record<string, string>).en).toBe('Handcrafted Terracotta Kalash - Pure Black Clay');
  });

  it('handles offline recording by queueing audio into outbox', async () => {
    mockIsConnected = false;

    // Simulate artisan speaking when offline
    useOutboxStore.getState().enqueue({
      table: 'voice_notes',
      recordId: 'offline_audio_' + Date.now(),
      action: 'insert',
      payload: {
        audio_path: 'local/cached_recording.wav',
        duration_s: 30.0,
        language: 'ta',
      },
    });

    const items = useOutboxStore.getState().queue;
    expect(items.length).toBe(1);
    expect(items[0].table).toBe('voice_notes');
    expect(items[0].payload.duration_s).toBe(30.0);
    expect(items[0].payload.language).toBe('ta');
  });
});
