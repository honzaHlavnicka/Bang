import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import csTranslation from './locales/cs.json';
import enTranslation from './locales/en.json';

import config from './src/config';

const languageDetector = new LanguageDetector();
languageDetector.addDetector({
  name: 'appConfig',
  lookup() {
    return config.lang;
  }
});

i18n
  .use(languageDetector)
  .use(initReactI18next)
  .init({
    supportedLngs: ['cs', 'en'],
    resources: {
      cs: { translation: csTranslation },
      en: { translation: enTranslation }
    },
    fallbackLng: "en",
    interpolation: {
      escapeValue: false
    },
    detection: {
      order: ['path', 'appConfig', 'localStorage', 'navigator'],
      lookupFromPathIndex: 0, 
      caches: ['localStorage']
    }
});

export default i18n;

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: typeof csTranslation;
    };
  }
}