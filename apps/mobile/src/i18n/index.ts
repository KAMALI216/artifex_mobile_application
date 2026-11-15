import i18n, { Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  enResources,
  hiResources,
  taResources,
  teResources,
  knResources,
  mlResources,
  mrResources,
  bnResources,
  guResources,
  orResources,
  paResources,
} from './locales/index';

export { SUPPORTED_LANGUAGES, LanguageDefinition } from './languages';
export { formatCurrency, formatDate } from './formatters';

export const resources: Resource = {
  en: enResources,
  hi: hiResources,
  ta: taResources,
  te: teResources,
  kn: knResources,
  ml: mlResources,
  mr: mrResources,
  bn: bnResources,
  gu: guResources,
  or: orResources,
  pa: paResources,
};

// Fallback to English so non-Hindi languages never fall back to Hindi
i18n.use(initReactI18next).init({
  compatibilityJSON: 'v3',
  resources,
  lng: 'en', // Clean default
  fallbackLng: 'en', // Explicit English fallback
  ns: ['common', 'auth', 'artisan', 'buyer', 'pricing', 'consent'],
  defaultNS: 'common',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

export default i18n;
