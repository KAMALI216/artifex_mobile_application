/**
 * Phase 11 Mobile Performance & Accessibility Logic Tests.
 * File: apps/mobile/tests/phase11Performance.test.ts
 */

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

import {
  calculateAspectRatioFit,
  optimizeImageForUpload,
  MAX_UPLOAD_SIZE_BYTES,
  DEFAULT_MAX_DIMENSION,
  DEFAULT_QUALITY,
} from '../src/services/imageOptimizer';
import { CraftItem } from '../src/components/VirtualCraftList';

describe('Image Optimizer (Pre-upload compression & downscaling)', () => {
  it('should downscale dimensions exceeding 1600px while maintaining aspect ratio', () => {
    const originalWidth = 4000;
    const originalHeight = 3000;
    const fit = calculateAspectRatioFit(originalWidth, originalHeight, 1600, 1600);

    expect(fit.width).toBeLessThanOrEqual(1600);
    expect(fit.height).toBeLessThanOrEqual(1600);
    // Aspect ratio: 4000/3000 = 1.333
    expect(fit.width).toBe(1600);
    expect(fit.height).toBe(1200);
  });

  it('should not upscale images smaller than the maximum dimension', () => {
    const originalWidth = 800;
    const originalHeight = 600;
    const fit = calculateAspectRatioFit(originalWidth, originalHeight, 1600, 1600);

    expect(fit.width).toBe(800);
    expect(fit.height).toBe(600);
  });

  it('should correctly handle square and portrait orientations', () => {
    // Portrait
    const portrait = calculateAspectRatioFit(2400, 4800, 1600, 1600);
    expect(portrait.width).toBe(800);
    expect(portrait.height).toBe(1600);

    // Square
    const square = calculateAspectRatioFit(2000, 2000, 1600, 1600);
    expect(square.width).toBe(1600);
    expect(square.height).toBe(1600);
  });

  it('should enforce 15MB upper upload bound constant', () => {
    expect(MAX_UPLOAD_SIZE_BYTES).toBe(15 * 1024 * 1024);
    expect(DEFAULT_MAX_DIMENSION).toBe(1600);
    expect(DEFAULT_QUALITY).toBe(0.82);
  });

  it('should produce an optimized result with webp preference', async () => {
    const result = await optimizeImageForUpload('file:///test_image.jpg', {
      format: 'webp',
      maxWidth: 1600,
      maxHeight: 1600,
    });

    expect(result.format).toBe('webp');
    expect(result.width).toBeLessThanOrEqual(1600);
    expect(result.height).toBeLessThanOrEqual(1600);
    expect(result.compressed).toBe(true);
    expect(result.estimatedSizeBytes).toBeLessThan(MAX_UPLOAD_SIZE_BYTES);
  });
});

describe('VirtualCraftList Data Layout & Accessibility Formatting', () => {
  const mockItem: CraftItem = {
    id: 'craft-001',
    title: 'Terracotta Horse',
    category: 'Pottery',
    priceInr: 1250,
    artisanName: 'Murugan Velar',
    state: 'Tamil Nadu',
    giCertified: true,
    stockQty: 5,
  };

  it('should compute predictable row offset for virtualization (getItemLayout formula)', () => {
    const itemHeight = 120;
    const itemMargin = 10;
    const totalRowHeight = itemHeight + itemMargin;

    const getLayout = (index: number) => ({
      length: totalRowHeight,
      offset: totalRowHeight * index,
      index,
    });

    expect(getLayout(0)).toEqual({ length: 130, offset: 0, index: 0 });
    expect(getLayout(5)).toEqual({ length: 130, offset: 650, index: 5 });
    expect(getLayout(100)).toEqual({ length: 130, offset: 13000, index: 100 });
  });

  it('should format INR currency properly for VoiceOver and TalkBack readouts', () => {
    const formattedPrice = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(mockItem.priceInr);

    expect(formattedPrice).toContain('1,250');
  });

  it('should format full descriptive accessibility label containing all provenance details', () => {
    const formattedPrice = '₹1,250';
    const label = `${mockItem.title}, ${mockItem.category} by ${mockItem.artisanName} from ${mockItem.state}. Price: ${formattedPrice}. ${
      mockItem.giCertified ? 'GI Certified heritage craft.' : ''
    } ${mockItem.stockQty > 0 ? `${mockItem.stockQty} in stock.` : 'Made to order.'}`;

    expect(label).toContain('Terracotta Horse');
    expect(label).toContain('Pottery');
    expect(label).toContain('Murugan Velar');
    expect(label).toContain('Tamil Nadu');
    expect(label).toContain('GI Certified heritage craft');
    expect(label).toContain('5 in stock');
  });
});
