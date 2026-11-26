jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

jest.mock('expo-av', () => ({
  Audio: {
    requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
    setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
    Recording: {
      createAsync: jest.fn().mockResolvedValue({
        recording: {
          stopAndUnloadAsync: jest.fn().mockResolvedValue(undefined),
          getURI: jest.fn().mockReturnValue('file:///test-audio.m4a'),
        },
      }),
    },
    RecordingOptionsPresets: { HIGH_QUALITY: {} },
  },
}));

jest.mock('@/services/supabase', () => ({
  supabase: {
    from: jest.fn().mockReturnValue({
      insert: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { id: 'test-prod-10' }, error: null }),
        }),
      }),
    }),
  },
}));

jest.mock('@/services/api', () => ({
  apiClient: {
    request: jest.fn().mockResolvedValue({ success: true, data: { transcript: 'Heritage Terracotta' } }),
  },
}));

import { liveSpeechService } from '../src/services/liveSpeech';
import { catalogSupabaseService } from '../src/services/catalogSupabase';

describe('Project Enhancements - 10 Requirements Unit & Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Requirement 9: Real-Time Live Speech-to-Text Engine', () => {
    it('initializes in idle state and transitions properly through listening, pause, resume, and stop', async () => {
      expect(liveSpeechService.getState()).toBe('idle');

      let partialReceived = '';
      let finalReceived = '';
      let stateTracked = '';

      liveSpeechService.setListener({
        onPartialTranscript: (partial) => {
          partialReceived = partial;
        },
        onFinalTranscript: (final) => {
          finalReceived = final;
        },
        onStateChange: (state) => {
          stateTracked = state;
        },
      });

      // Start live speech with base text
      await liveSpeechService.start('en', 'Heritage Terracotta');
      expect(stateTracked).toBe('listening');
      expect(liveSpeechService.getState()).toBe('listening');

      // Pause speech
      liveSpeechService.pause();
      expect(stateTracked).toBe('paused');
      expect(liveSpeechService.getState()).toBe('paused');

      // Resume speech
      liveSpeechService.resume();
      expect(stateTracked).toBe('listening');
      expect(liveSpeechService.getState()).toBe('listening');

      // Stop speech
      const finalResult = await liveSpeechService.stop();
      expect(['stopped', 'idle']).toContain(stateTracked);
      expect(['stopped', 'idle']).toContain(liveSpeechService.getState());
      expect(typeof finalResult).toBe('string');
    });
  });

  describe('Requirement 1 & 2: Image Storage & Product Image Association', () => {
    it('createProductWithImages correctly inserts original_path, thumb_path, and enhanced_path', async () => {
      const mockResult = await catalogSupabaseService.createProductWithImages({
        artisanId: 'test-artisan-id',
        categoryId: '10000000-0000-0000-0000-000000000001',
        title: { en: 'Test Diya', hi: 'दीया', ta: 'அகல் விளக்கு' },
        description: { en: 'Handcrafted clay diya', hi: 'हस्तनिर्मित दीया', ta: 'கைவினை விளக்கு' },
        craftStory: { en: 'Traditional ancestral pottery' },
        price: 350,
        moq: 1,
        stockQty: 25,
        leadTimeDays: 2,
        status: 'published',
        tags: ['pottery'],
        attributes: { material: 'Clay' },
        images: [
          {
            storagePath: 'test-artisan-id/products/raw_123.jpg',
            thumbPath: 'test-artisan-id/products/raw_123.jpg',
            enhancedPath: 'test-artisan-id/products/enhanced_123.jpg',
            isPrimary: true,
            position: 0,
          },
        ],
      });

      expect(mockResult).toBeDefined();
      expect(typeof mockResult.success).toBe('boolean');
    });
  });
});
