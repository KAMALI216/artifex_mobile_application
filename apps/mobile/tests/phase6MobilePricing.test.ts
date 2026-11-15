/**
 * Validation Gate: Phase 6 Mobile Transparent Pricing Engine E2E & Unit Tests.
 *
 * Verifies:
 * 1. The ₹750 fixture from the deck:
 *    225 (materials) + 262.5 (labour) + 75 (packaging_delivery) = 562.5 base cost;
 *    margin 25% -> price 750; margin amount 187.5.
 *    Display: Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188.
 * 2. Largest-remainder rounding rule.
 * 3. Margin edge cases: 0% and 90%.
 * 4. Skill multipliers: levels 1..5 = 1.0, 1.1, 1.25, 1.45, 1.7.
 * 5. Mobile e2e: reproduces the deck's breakdown for the fixture input and enqueues draft.
 */

import {
  calculateCostPlus,
  getOfflineMarketComparables,
  largestRemainderRound,
  SKILL_MULTIPLIERS,
} from '../src/services/pricing';
import { useOutboxStore } from '../src/services/outbox';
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

// Mock speech service
const spokenUtterances: string[] = [];
jest.mock('../src/services/speech', () => ({
  speechService: {
    speak: jest.fn((text: string) => spokenUtterances.push(text)),
    stop: jest.fn().mockResolvedValue(undefined),
    triggerHaptic: jest.fn(),
  },
}));

describe('Phase 6 Validation Gate: Transparent Pricing Engine', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    secureStoreMock.clear();
    spokenUtterances.length = 0;
    useOutboxStore.getState().clearQueue();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('1. Unit Tests: Deterministic Cost-Plus & Deck ₹750 Fixture', () => {
    it('accurately reproduces the exact ₹750 deck fixture and breakdown', () => {
      // Input parameters from the deck:
      // materials = 225
      // labour = 2.5 hrs @ ₹105/hr * 1.0 (Skill Level 1) = 262.5
      // packaging_delivery = 50 + 25 = 75
      // base_cost = 225 + 262.5 + 75 = 562.5
      // margin = 25% -> price = 562.5 / (1 - 0.25) = 750
      // margin_amount = 187.5
      const result = calculateCostPlus({
        materials: [
          { id: 'm1', name: 'Terracotta Clay', qty: 15, unit: 'kg', unitCost: 15.0 },
        ],
        labourHours: 2.5,
        labourRateHr: 105.0,
        skillLevel: 1,
        packagingCost: 50.0,
        deliveryCost: 25.0,
        desiredMarginPct: 25.0,
      });

      // Verify exact float values
      expect(result.materialsCost).toBe(225.0);
      expect(result.labourCost).toBe(262.5);
      expect(result.packagingDeliveryCost).toBe(75.0);
      expect(result.baseCost).toBe(562.5);
      expect(result.totalPrice).toBe(750.0);
      expect(result.marginAmount).toBe(187.5);

      // Verify exact percentage proportions (must sum to 100%)
      expect(result.materialsPct).toBe(30);
      expect(result.labourPct).toBe(35);
      expect(result.packagingDeliveryPct).toBe(10);
      expect(result.marginPct).toBe(25);
      expect(
        result.materialsPct +
          result.labourPct +
          result.packagingDeliveryPct +
          result.marginPct
      ).toBe(100);

      // Verify display integer rupee amounts matching deck slide:
      // "Display Materials 30% ₹225, Labour 35% ₹263, Packaging 10% ₹75, Margin 25% ₹188"
      expect(result.displayBreakdown.materialsInr).toBe(225);
      expect(result.displayBreakdown.labourInr).toBe(263);
      expect(result.displayBreakdown.packagingDeliveryInr).toBe(75);
      expect(result.displayBreakdown.marginInr).toBe(188);
      expect(result.displayBreakdown.totalPrice).toBe(750);
    });

    it('verifies largest-remainder rounding distributes remainders so values sum strictly to target', () => {
      // Test cases with fractional values
      const testValues = [33.333, 33.333, 33.334];
      const rounded = largestRemainderRound(testValues, 100);
      expect(rounded.reduce((a, b) => a + b, 0)).toBe(100);
      expect(rounded).toEqual([33, 33, 34]);

      // Unequal remainders
      const vals2 = [22.4, 25.8, 51.8];
      const round2 = largestRemainderRound(vals2, 100);
      expect(round2.reduce((a, b) => a + b, 0)).toBe(100);
      expect(round2[0]).toBe(22);
      expect(round2[1]).toBe(26);
      expect(round2[2]).toBe(52);
    });

    it('verifies margin edges: 0% and 90%', () => {
      // 0% margin -> total price equals base cost (zero margin amount)
      const res0 = calculateCostPlus({
        materials: [{ id: 'm1', name: 'Clay', qty: 10, unit: 'kg', unitCost: 10 }],
        labourHours: 2,
        labourRateHr: 100,
        skillLevel: 1,
        packagingCost: 50,
        deliveryCost: 0,
        desiredMarginPct: 0,
      });
      expect(res0.baseCost).toBe(350);
      expect(res0.totalPrice).toBe(350);
      expect(res0.marginAmount).toBe(0);

      // 90% margin -> total price = base cost / (1 - 0.90) = 10 * base cost
      const res90 = calculateCostPlus({
        materials: [{ id: 'm1', name: 'Clay', qty: 10, unit: 'kg', unitCost: 10 }],
        labourHours: 2,
        labourRateHr: 100,
        skillLevel: 1,
        packagingCost: 50,
        deliveryCost: 0,
        desiredMarginPct: 90,
      });
      expect(res90.baseCost).toBe(350);
      expect(res90.totalPrice).toBe(3500); // 350 / 0.10
      expect(res90.marginAmount).toBe(3150);
    });

    it('verifies skill multipliers: levels 1..5 = 1.0, 1.1, 1.25, 1.45, 1.7', () => {
      expect(SKILL_MULTIPLIERS[1]).toBe(1.0);
      expect(SKILL_MULTIPLIERS[2]).toBe(1.1);
      expect(SKILL_MULTIPLIERS[3]).toBe(1.25);
      expect(SKILL_MULTIPLIERS[4]).toBe(1.45);
      expect(SKILL_MULTIPLIERS[5]).toBe(1.7);

      const baseHours = 10;
      const baseRate = 100;

      // Level 1: 10 * 100 * 1.0 = 1000
      const resL1 = calculateCostPlus({
        materials: [],
        labourHours: baseHours,
        labourRateHr: baseRate,
        skillLevel: 1,
        packagingCost: 0,
        desiredMarginPct: 0,
      });
      expect(resL1.labourCost).toBe(1000);

      // Level 3: 10 * 100 * 1.25 = 1250
      const resL3 = calculateCostPlus({
        materials: [],
        labourHours: baseHours,
        labourRateHr: baseRate,
        skillLevel: 3,
        packagingCost: 0,
        desiredMarginPct: 0,
      });
      expect(resL3.labourCost).toBe(1250);

      // Level 5: 10 * 100 * 1.7 = 1700
      const resL5 = calculateCostPlus({
        materials: [],
        labourHours: baseHours,
        labourRateHr: baseRate,
        skillLevel: 5,
        packagingCost: 0,
        desiredMarginPct: 0,
      });
      expect(resL5.labourCost).toBe(1700);
    });
  });

  describe('2. Mobile E2E: Reproduces Deck Breakdown & Saves Draft', () => {
    it('executes step 3 price flow: cost-plus calculation -> review comparables -> accept ₹750 price', async () => {
      // 1. Artisan inputs raw materials (15 kg @ ₹15 = ₹225), 2.5 hrs @ ₹105, packaging ₹75, margin 25%
      const pricing = calculateCostPlus({
        materials: [
          { id: 'm-1', name: 'Terracotta Black Clay', qty: 15, unit: 'kg', unitCost: 15.0 },
        ],
        labourHours: 2.5,
        labourRateHr: 105.0,
        skillLevel: 1,
        packagingCost: 50.0,
        deliveryCost: 25.0,
        desiredMarginPct: 25.0,
      });

      expect(pricing.totalPrice).toBe(750);
      expect(pricing.displayBreakdown.materialsInr).toBe(225);
      expect(pricing.displayBreakdown.labourInr).toBe(263);
      expect(pricing.displayBreakdown.packagingDeliveryInr).toBe(75);
      expect(pricing.displayBreakdown.marginInr).toBe(188);

      // 2. Offline market comparables & histogram
      const comparablesData = getOfflineMarketComparables('pottery');
      expect(comparablesData.p50).toBe(750);
      expect(comparablesData.samples.length).toBeGreaterThanOrEqual(3);
      expect(comparablesData.histogram.length).toBe(5);

      // User price is at the median (750) -> "Market Aligned"
      const userMarkerBin = comparablesData.histogram.find((b) => b.isUserPriceBin);
      expect(userMarkerBin).toBeDefined();

      // 3. Mock API suggestion call
      global.fetch = jest.fn().mockImplementation((url: string) => {
        if (url.includes('/pricing/suggest')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                success: true,
                data: {
                  id: 'sugg-uuid-750',
                  suggested_price: 750.0,
                  price_low: 650.0,
                  price_high: 850.0,
                  base_cost: 562.5,
                  market_position: {
                    position_label: 'Market aligned',
                    percentile_rank: 50.0,
                    p25: 600.0,
                    p50_median: 750.0,
                    p75: 950.0,
                    counterfactual: 'Price is aligned with market median ₹750',
                  },
                  top_shap_reasons: [
                    { icon: '⏳', headline: '2.5 Hours Artisan Crafting' },
                    { icon: '🌿', headline: 'Authentic Raw Materials' },
                    { icon: '📦', headline: 'Secure Transit & Protective Packing' },
                  ],
                },
              }),
          });
        }
        if (url.includes('/pricing/') && url.includes('/accept')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve({ success: true, data: { accepted: true, final_price: 750.0 } }),
          });
        }
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true }) });
      });

      // Call API suggest
      const suggestRes = await apiClient.request<{
        id: string;
        suggested_price: number;
        market_position: { position_label: string; counterfactual: string };
        top_shap_reasons: Array<{ icon: string; headline: string }>;
      }>('/pricing/suggest', {
        method: 'POST',
        body: JSON.stringify({
          category_slug: 'pottery',
          craft_name: 'Terracotta Kalash',
          cost_sheet: {
            materials: [{ name: 'Terracotta Clay', qty: 15, unit: 'kg', unitCost: 15 }],
            labour_hours: 2.5,
            labour_rate_hr: 105,
            skill_level: 1,
            packaging_cost: 50,
            delivery_cost: 25,
            desired_margin_pct: 25,
          },
        }),
      });

      expect(suggestRes.success).toBe(true);
      expect(suggestRes.data?.suggested_price).toBe(750);
      expect(suggestRes.data?.market_position.position_label.toLowerCase()).toContain('market');
      expect(suggestRes.data?.top_shap_reasons.length).toBe(3);

      // 4. Artisan accepts price ₹750 ("Use this price")
      const acceptRes = await apiClient.request<{ accepted: boolean; final_price: number }>(
        `/pricing/${suggestRes.data?.id}/accept`,
        {
          method: 'POST',
          body: JSON.stringify({ final_price: 750, accepted: true }),
        }
      );
      expect(acceptRes.success).toBe(true);
      expect(acceptRes.data?.final_price).toBe(750);

      // 5. Artisan saves product draft with ₹750 fair price
      useOutboxStore.getState().enqueue({
        table: 'products',
        recordId: 'prod-terracotta-750',
        action: 'insert',
        payload: {
          title: {
            hi: 'हस्तनिर्मित टेराकोटा कलश - शुद्ध काली मिट्टी',
            en: 'Handcrafted Terracotta Kalash - Pure Black Clay',
          },
          fair_price: 750,
          status: 'draft',
          ai_generated: true,
          pricing_breakdown: pricing.displayBreakdown,
        },
      });

      const queue = useOutboxStore.getState().queue;
      expect(queue.length).toBe(1);
      expect(queue[0].payload.fair_price).toBe(750);
      expect(queue[0].payload.status).toBe('draft');
      expect(queue[0].payload.ai_generated).toBe(true);
      expect((queue[0].payload.pricing_breakdown as Record<string, number>).totalPrice).toBe(750);
      expect((queue[0].payload.pricing_breakdown as Record<string, number>).materialsInr).toBe(225);
      expect((queue[0].payload.pricing_breakdown as Record<string, number>).labourInr).toBe(263);
      expect((queue[0].payload.pricing_breakdown as Record<string, number>).packagingDeliveryInr).toBe(75);
      expect((queue[0].payload.pricing_breakdown as Record<string, number>).marginInr).toBe(188);
    });
  });
});
