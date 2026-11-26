jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o: any) => o.android || o.default },
  Alert: { alert: jest.fn() },
  StyleSheet: { create: (s: any) => s },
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

jest.mock('../src/services/api', () => ({
  apiClient: {
    request: jest.fn().mockResolvedValue({ success: true, data: { transcript: 'Spoken text' } }),
  },
}));

jest.mock('../src/services/supabase', () => ({
  supabase: {
    auth: {
      signOut: jest.fn().mockResolvedValue({ error: null }),
      getSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
    },
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
    }),
  },
}));

import {
  toUserFriendlyMessage,
  safeGoBack,
  showUserFriendlyAlert,
} from '../src/services/userFriendlyErrors';
import { liveSpeechService } from '../src/services/liveSpeech';
import {
  calculateCropRect,
  imageCropper,
  CropRatio,
} from '../src/services/imageCropper';
import { useAuthStore } from '../src/stores/authStore';

describe('Prompt 10: Critical Fixes & Requirements Verification', () => {
  describe('1. User-Friendly Error Handling Service', () => {
    it('maps network errors to connection guidance', () => {
      const msg1 = toUserFriendlyMessage(new Error('Network request failed'));
      expect(msg1).toBe('Unable to connect. Please check your internet connection.');

      const msg2 = toUserFriendlyMessage({ message: 'Failed to fetch' });
      expect(msg2).toBe('Unable to connect. Please check your internet connection.');
    });

    it('maps microphone concurrency & permission errors to user-friendly messages', () => {
      const msg1 = toUserFriendlyMessage('Only one Recording object can be prepared at a given time');
      expect(msg1).toBe('Microphone is already in use. Please try again.');

      const msg2 = toUserFriendlyMessage('Microphone permission denied');
      expect(msg2).toBe('Please allow microphone access in your phone settings.');
    });

    it('maps storage upload errors and database persistence errors', () => {
      const msg1 = toUserFriendlyMessage(new Error('Storage upload error: body.has is not a function'));
      expect(msg1).toBe('Image upload failed. Please try again.');

      const msg2 = toUserFriendlyMessage('Product save failed in database');
      expect(msg2).toBe("We couldn't save your product. Your entered details are safe. Please try again.");
    });

    it('maps authentication, expired session, navigation, and AI failures', () => {
      expect(toUserFriendlyMessage('Invalid login credentials')).toBe(
        'Sign-in failed. Please check your details and try again.'
      );
      expect(toUserFriendlyMessage('JWT expired: token has expired')).toBe(
        'Your session has expired. Please sign in again.'
      );
      expect(toUserFriendlyMessage('GO_BACK was not handled by any navigator')).toBe(
        "You're already on the main screen."
      );
      expect(toUserFriendlyMessage('AI generation failed: rate limit exceeded')).toBe(
        "We couldn't generate the description. You can enter it manually."
      );
    });

    it('safeGoBack prevents GO_BACK unhandled error and uses fallback route', () => {
      const mockRouter = {
        canGoBack: jest.fn().mockReturnValue(false),
        back: jest.fn(),
        replace: jest.fn(),
      };

      safeGoBack(mockRouter, '/(artisan)/products');
      expect(mockRouter.canGoBack).toHaveBeenCalled();
      expect(mockRouter.back).not.toHaveBeenCalled();
      expect(mockRouter.replace).toHaveBeenCalledWith('/(artisan)/products');

      // When canGoBack is true
      mockRouter.canGoBack.mockReturnValue(true);
      safeGoBack(mockRouter, '/(artisan)/products');
      expect(mockRouter.back).toHaveBeenCalled();
    });
  });

  describe('2. Microphone Stopping & Automatic Restarting Prevention', () => {
    beforeEach(() => {
      liveSpeechService.reset();
    });

    it('initializes in idle state and transitions explicitly through lifecycle', async () => {
      expect(liveSpeechService.getState()).toBe('idle');
      expect(liveSpeechService.isStopped()).toBe(true);

      const states: string[] = [];
      liveSpeechService.setListener({
        onStateChange: (st) => states.push(st),
      });

      // 1. User taps Start -> starts recording
      await liveSpeechService.start('en', 'Authentic terracotta pot');
      expect(liveSpeechService.getState()).toBe('listening');

      // 2. User taps Pause -> pauses without losing state
      liveSpeechService.pause();
      expect(liveSpeechService.getState()).toBe('paused');

      // 3. User taps Resume -> resumes explicitly
      liveSpeechService.resume();
      expect(liveSpeechService.getState()).toBe('listening');

      // 4. User taps Stop -> terminates recording completely
      const result = await liveSpeechService.stop();
      expect(liveSpeechService.getState()).toBe('stopped');
      expect(liveSpeechService.isStopped()).toBe(true);
      expect(typeof result).toBe('string');
    });

    it('stop releases resources and does NOT automatically restart after waiting', async () => {
      await liveSpeechService.start('en');
      expect(liveSpeechService.getState()).toBe('listening');

      await liveSpeechService.stop();
      expect(liveSpeechService.getState()).toBe('stopped');

      // Simulate a wait period (e.g. 10 seconds or simulated tick)
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Must remain stopped!
      expect(liveSpeechService.getState()).toBe('stopped');
      expect(liveSpeechService.isStopped()).toBe(true);
    });
  });

  describe('3. Image Cropping Pipeline & Ratio Calculation', () => {
    it('for 1:1 selection on portrait image, width strictly equals height', () => {
      const portrait = { width: 600, height: 1200 };
      const crop = calculateCropRect(portrait.width, portrait.height, '1:1');

      expect(crop.width).toBe(600);
      expect(crop.height).toBe(600);
      expect(crop.width).toBe(crop.height); // Strict equality
      expect(crop.originX).toBe(0);
      expect(crop.originY).toBe(300); // Centered vertically
    });

    it('for 1:1 selection on landscape image, width strictly equals height', () => {
      const landscape = { width: 1400, height: 800 };
      const crop = calculateCropRect(landscape.width, landscape.height, '1:1');

      expect(crop.width).toBe(800);
      expect(crop.height).toBe(800);
      expect(crop.width).toBe(crop.height);
      expect(crop.originX).toBe(300); // Centered horizontally
      expect(crop.originY).toBe(0);
    });

    it('supports 4:3 landscape ratio calculation without distortion', () => {
      const square = { width: 1000, height: 1000 };
      const crop = calculateCropRect(square.width, square.height, '4:3');

      expect(crop.width).toBe(1000);
      expect(crop.height).toBe(750); // 1000 * 3/4 = 750
      expect(crop.originX).toBe(0);
      expect(crop.originY).toBe(125);
    });

    it('supports 3:4 portrait ratio calculation without distortion', () => {
      const square = { width: 1000, height: 1000 };
      const crop = calculateCropRect(square.width, square.height, '3:4');

      expect(crop.height).toBe(1000);
      expect(crop.width).toBe(750); // 1000 * 3/4 = 750
      expect(crop.originX).toBe(125);
      expect(crop.originY).toBe(0);
    });

    it('supports 16:9 and 9:16 aspect ratios', () => {
      const img = { width: 1600, height: 1600 };
      const crop169 = calculateCropRect(img.width, img.height, '16:9');
      expect(crop169.width).toBe(1600);
      expect(crop169.height).toBe(900);

      const crop916 = calculateCropRect(img.width, img.height, '9:16');
      expect(crop916.width).toBe(900);
      expect(crop916.height).toBe(1600);
    });

    it('cropImage generates a separate cropped file and preserves original', async () => {
      const originalUri = 'file:///photos/artisan_craft_pot.jpg';
      const cropResult = await imageCropper.cropImage(originalUri, '1:1', undefined, 800, 1200);

      expect(cropResult.width).toBe(cropResult.height);
      expect(cropResult.ratio).toBe('1:1');
      expect(cropResult.originalUri).toBe(originalUri);
      expect(cropResult.uri).not.toBe(originalUri); // Distinct separate URI
    });

    it('supports freehand draggable cropping with flexible arbitrary bounds', () => {
      const img = { width: 1000, height: 800 };
      const customBounds = { x: 0.1, y: 0.2, width: 0.5, height: 0.6 };
      const crop = calculateCropRect(img.width, img.height, 'free', customBounds);

      expect(crop.originX).toBe(100); // 0.1 * 1000
      expect(crop.originY).toBe(160); // 0.2 * 800
      expect(crop.width).toBe(500);   // 0.5 * 1000
      expect(crop.height).toBe(480);  // 0.6 * 800
    });
  });

  describe('5. Profile Sign Out and Session Clearance', () => {
    it('signOut cleanly clears user, session, profile, and role state within timeout', async () => {
      const store = useAuthStore.getState();

      // Login as guest first
      store.loginAsGuest('artisan');
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user).not.toBeNull();

      // Sign out
      await store.signOut();

      // Verify all private state is cleared
      const postState = useAuthStore.getState();
      expect(postState.isAuthenticated).toBe(false);
      expect(postState.user).toBeNull();
      expect(postState.session).toBeNull();
      expect(postState.profile).toBeNull();
      expect(postState.role).toBeNull();
      expect(postState.isGuest).toBe(false);
    });
  });
});
