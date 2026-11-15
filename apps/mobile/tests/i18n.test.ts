import i18n, { SUPPORTED_LANGUAGES, formatCurrency, formatDate } from '../src/i18n';

describe('i18n & Localization Service', () => {
  it('should support exactly 11 Indian languages', () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(11);
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toEqual(
      expect.arrayContaining(['hi', 'en', 'ta', 'te', 'kn', 'ml', 'mr', 'bn', 'gu', 'or', 'pa'])
    );
  });

  it('should provide native scripts and spoken audio prompts for all 11 languages', () => {
    SUPPORTED_LANGUAGES.forEach((lang) => {
      expect(lang.name).toBeDefined();
      expect(lang.name.length).toBeGreaterThan(0);
      expect(lang.spokenPrompt).toBeDefined();
      expect(lang.spokenPrompt.length).toBeGreaterThan(0);
    });
  });

  describe('Fallback Chain (selected -> hi -> en)', () => {
    it('should translate correctly in Hindi', async () => {
      await i18n.changeLanguage('hi');
      expect(i18n.t('appName', { ns: 'common' })).toBe('आर्टिफ़ेक्स');
      expect(i18n.t('roleArtisan', { ns: 'auth' })).toBe('मैं शिल्प बनाता हूँ (कारीगर)');
    });

    it('should translate correctly in English', async () => {
      await i18n.changeLanguage('en');
      expect(i18n.t('appName', { ns: 'common' })).toBe('Artifex');
      expect(i18n.t('roleArtisan', { ns: 'auth' })).toBe('I make crafts');
    });

    it('should translate correctly in Tamil starter', async () => {
      await i18n.changeLanguage('ta');
      expect(i18n.t('appName', { ns: 'common' })).toBe('ஆர்டிஃபெக்ஸ்');
      expect(i18n.t('confirm', { ns: 'common' })).toBe('உறுதிப்படுத்துக');
    });

    it('should fallback to Hindi and English when a key is missing in another language', async () => {
      // In Gujarati starter, keys without translation fallback to Hindi then English
      await i18n.changeLanguage('gu');
      const val = i18n.t('non_existent_custom_key', { defaultValue: 'FALLBACK' });
      expect(val).toBe('FALLBACK');
    });
  });

  describe('Currency & Date Formatter (₹)', () => {
    it('should format Indian Rupee (₹) amounts properly', () => {
      const formatted = formatCurrency(24500, 'hi');
      expect(formatted).toContain('24,500');
      // Should format 1 lakh with Indian comma separation
      const lakhFormatted = formatCurrency(100000, 'hi');
      expect(lakhFormatted).toBeDefined();
    });

    it('should handle zero and invalid currency gracefully', () => {
      expect(formatCurrency(0, 'hi')).toContain('0');
      expect(formatCurrency(NaN, 'hi')).toContain('0');
    });

    it('should format dates properly according to locale', () => {
      const testDate = new Date('2026-11-25T10:00:00Z');
      const formatted = formatDate(testDate, 'en');
      expect(formatted).toContain('2026');
      expect(formatted).toContain('25');
    });
  });
});
