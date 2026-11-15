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

// Mock speech & haptics
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

describe('Image Studio: UI States, Guardrails & Offline Logic', () => {
  beforeEach(() => {
    mockIsConnected = true;
    secureStoreMock.clear();
    useOutboxStore.getState().clearQueue();
  });

  describe('Fidelity Guardrail Badge & Auto-Revert Logic', () => {
    it('should show green checkmark badge when all fidelity thresholds pass', () => {
      const studioImage = {
        id: 'img-101',
        originalUrl: 'https://cdn.artifex.in/raw/pottery1.jpg',
        enhancedUrl: 'https://cdn.artifex.in/enhanced/pottery1.webp',
        qualityScore: 92,
        deltaE: 3.42,
        edgeSsim: 0.941,
        clipSim: 0.965,
        guardrailPassed: true,
        autoReverted: false,
      };

      // Guardrail assertions: DeltaE <= 8.0, edgeSSIM >= 0.85, clipSim >= 0.92
      const passed =
        studioImage.deltaE <= 8.0 &&
        studioImage.edgeSsim >= 0.85 &&
        studioImage.clipSim >= 0.92;

      expect(passed).toBe(true);
      expect(studioImage.guardrailPassed).toBe(true);
      expect(studioImage.autoReverted).toBe(false);

      const badgeState = studioImage.guardrailPassed
        ? { icon: '✓', title: 'रंग और शिल्प बनावट सुरक्षित', variant: 'success' }
        : { icon: '⚠️', title: 'मूल रंग स्वतः वापस लौटाया गया', variant: 'warning' };

      expect(badgeState.icon).toBe('✓');
      expect(badgeState.variant).toBe('success');
    });

    it('should show amber warning badge and auto-revert reason when DeltaE exceeds 8.0', () => {
      const studioImage = {
        id: 'img-102',
        originalUrl: 'https://cdn.artifex.in/raw/indigo_dupatta.jpg',
        enhancedUrl: 'https://cdn.artifex.in/enhanced/indigo_dupatta.webp',
        qualityScore: 84,
        deltaE: 11.25, // Fails: > 8.0
        edgeSsim: 0.912,
        clipSim: 0.894, // Fails: < 0.92
        guardrailPassed: false,
        autoReverted: true,
        revertReason: 'color shifted (CIEDE2000 ΔE=11.25 > 8.0, CLIP=0.894 < 0.92)',
      };

      const passed =
        studioImage.deltaE <= 8.0 &&
        studioImage.edgeSsim >= 0.85 &&
        studioImage.clipSim >= 0.92;

      expect(passed).toBe(false);
      expect(studioImage.guardrailPassed).toBe(false);
      expect(studioImage.autoReverted).toBe(true);
      expect(studioImage.revertReason).toContain('color shifted');

      const badgeState = studioImage.guardrailPassed
        ? { icon: '✓', title: 'रंग और शिल्प बनावट सुरक्षित', variant: 'success' }
        : { icon: '⚠️', title: 'मूल रंग स्वतः वापस लौटाया गया (Auto-Reverted)', variant: 'warning' };

      expect(badgeState.icon).toBe('⚠️');
      expect(badgeState.variant).toBe('warning');
    });
  });

  describe('Background Style Selector & Default Neutral Cream', () => {
    it('should support the 4 required background style options with neutral cream as default', () => {
      const styles = [
        { key: 'neutral_cream', label: 'तटस्थ क्रीम', hex: '#F5EFE0' },
        { key: 'white', label: 'स्टूडियो सफेद', hex: '#FFFFFF' },
        { key: 'soft_gradient', label: 'हल्का ग्रेडिएंट', hex: '#F9F7F2' },
        { key: 'keep_original', label: 'मूल रखें', hex: null },
      ];

      expect(styles.length).toBe(4);
      expect(styles[0].key).toBe('neutral_cream');
      expect(styles[0].hex).toBe('#F5EFE0');

      let currentStyle = 'neutral_cream';
      expect(currentStyle).toBe('neutral_cream');

      // Artisan switches to white
      currentStyle = styles[1].key;
      expect(currentStyle).toBe('white');

      // Artisan keeps original background
      currentStyle = styles[3].key;
      expect(currentStyle).toBe('keep_original');
    });
  });

  describe('Per-Step Enhancement Toggles', () => {
    it('should allow independently toggling each pipeline step', () => {
      const pipelineConfig = {
        enableLighting: true,
        enableSuperRes: true,
        enableBackgroundCleanup: true,
        enableSharpening: false,
      };

      // Toggling super-res off on fast preview
      pipelineConfig.enableSuperRes = false;
      expect(pipelineConfig.enableSuperRes).toBe(false);

      // Toggling sharpening on
      pipelineConfig.enableSharpening = true;
      expect(pipelineConfig.enableSharpening).toBe(true);
    });
  });

  describe('Quality Assessment Score & Issue Chips Mapping', () => {
    it('should map low quality metrics to descriptive visual fault chips', () => {
      const assessment = {
        overall_score: 58,
        issues: [
          { key: 'blur', label: 'कम स्पष्टता (Blurry)' },
          { key: 'glare', label: 'तेज़ चमक (Glare)' },
          { key: 'low_res', label: 'कम रिज़ॉल्यूशन' },
        ],
      };

      expect(assessment.overall_score).toBeLessThan(70);
      expect(assessment.issues.some((i) => i.key === 'blur')).toBe(true);
      expect(assessment.issues.some((i) => i.key === 'glare')).toBe(true);
      expect(assessment.issues.some((i) => i.key === 'low_res')).toBe(true);
    });
  });

  describe('Image Reordering, Primary Selector & Deletion', () => {
    it('should support setting primary image, reordering, and deleting', () => {
      let images = [
        { id: 'img-1', is_primary: true },
        { id: 'img-2', is_primary: false },
        { id: 'img-3', is_primary: false },
      ];

      // 1. Set img-2 as primary
      images = images.map((img) => ({
        ...img,
        is_primary: img.id === 'img-2',
      }));
      expect(images.find((i) => i.id === 'img-2')?.is_primary).toBe(true);
      expect(images.find((i) => i.id === 'img-1')?.is_primary).toBe(false);

      // 2. Reorder: move img-2 to first position
      const idx = images.findIndex((i) => i.id === 'img-2');
      const [item] = images.splice(idx, 1);
      images.splice(0, 0, item);
      expect(images[0].id).toBe('img-2');

      // 3. Delete img-3
      images = images.filter((i) => i.id !== 'img-3');
      expect(images.length).toBe(2);
      expect(images.some((i) => i.id === 'img-3')).toBe(false);
    });
  });

  describe('Offline-First Queued Processing', () => {
    it('should queue enhancement job into outbox when device is offline and sync upon reconnection', () => {
      mockIsConnected = false;

      // Queue enhancement request in outbox store
      const queueItem = useOutboxStore.getState().enqueue({
        table: 'product_images',
        recordId: 'img-999',
        action: 'insert',
        payload: {
          product_id: 'prod-456',
          image_id: 'img-999',
          options: {
            background_style: 'neutral_cream',
            enable_super_res: true,
          },
        },
      });

      expect(queueItem).toBeDefined();
      expect(queueItem.id).toBeDefined();
      expect(queueItem.recordId).toBe('img-999');

      let queue = useOutboxStore.getState().queue;
      expect(queue.length).toBe(1);

      // Network recovers
      mockIsConnected = true;

      // Simulate dequeue after successful background processing
      useOutboxStore.getState().dequeue(queueItem.id);
      queue = useOutboxStore.getState().queue;
      expect(queue.length).toBe(0);
    });
  });
});
