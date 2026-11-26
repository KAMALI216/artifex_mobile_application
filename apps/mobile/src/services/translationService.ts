import { apiClient } from './api';

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  detectedLanguage?: string;
  fromCache: boolean;
}

class TranslationService {
  private cache: Map<string, string> = new Map();

  private getCacheKey(text: string, sourceLang: string, targetLang: string): string {
    return `${sourceLang}->${targetLang}::${text.trim()}`;
  }

  public getCached(text: string, targetLang: string = 'en', sourceLang: string = 'auto'): string | null {
    const key = this.getCacheKey(text, sourceLang, targetLang);
    return this.cache.get(key) || null;
  }

  public async translate(
    text: string,
    targetLanguage: string = 'en',
    sourceLanguage: string = 'auto'
  ): Promise<TranslationResult> {
    if (!text || !text.trim()) {
      return {
        originalText: text,
        translatedText: text,
        sourceLanguage,
        targetLanguage,
        fromCache: true,
      };
    }

    const cacheKey = this.getCacheKey(text, sourceLanguage, targetLanguage);
    if (this.cache.has(cacheKey)) {
      return {
        originalText: text,
        translatedText: this.cache.get(cacheKey)!,
        sourceLanguage,
        targetLanguage,
        fromCache: true,
      };
    }

    try {
      const response = await apiClient.translateText(text.trim(), sourceLanguage, targetLanguage);
      if (response && response.data && response.data.translated_text) {
        const translated = response.data.translated_text;
        this.cache.set(cacheKey, translated);
        return {
          originalText: text,
          translatedText: translated,
          sourceLanguage: response.data.source_language || sourceLanguage,
          targetLanguage,
          detectedLanguage: (response.data as any).detected_language,
          fromCache: false,
        };
      }
    } catch (err) {
      console.warn('[TranslationService] Translation API error:', err);
    }

    // Fallback: return original text if translation fails
    return {
      originalText: text,
      translatedText: text,
      sourceLanguage,
      targetLanguage,
      fromCache: false,
    };
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

export const translationService = new TranslationService();
