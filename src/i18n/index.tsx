import React, { createContext, useContext, useEffect, useState } from 'react';

export type LocaleCode = 'en' | 'te' | 'hi' | 'kn' | 'ta' | 'ml';

const LOCALE_KEY = 'locale:preferred';

type Translations = Record<string, string>;

const localeFiles: Record<LocaleCode, () => Promise<Translations>> = {
  en: async () => (await import('../locales/en.json')).default,
  te: async () => (await import('../locales/te.json')).default,
  hi: async () => (await import('../locales/hi.json')).default,
  kn: async () => (await import('../locales/kn.json')).default,
  ta: async () => (await import('../locales/ta.json')).default,
  ml: async () => (await import('../locales/ml.json')).default,
};

interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (l: LocaleCode) => void;
  t: (key: string) => string;
  translations: Translations;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<LocaleCode>('en');
  const [translations, setTranslations] = useState<Translations>({});

  const loadLocale = async (l: LocaleCode) => {
    try {
      const file = await localeFiles[l]();
      setTranslations(file as Translations);
      // apply to DOM nodes marked with data-i18n
      try { applyTranslationsToDOM(file as Translations); } catch (e) { /* ignore */ }
      // dispatch legacy event
      try { window.dispatchEvent(new CustomEvent('locale:change', { detail: l })); } catch (e) { /* ignore */ }
    } catch (e) {
      // fallback to English
      const en = await localeFiles['en']();
      setTranslations(en as Translations);
      try { applyTranslationsToDOM(en as Translations); } catch (err) {}
    }
  };

  useEffect(() => {
    const stored = localStorage.getItem(LOCALE_KEY) as LocaleCode | null;
    const navLang = (navigator.language || (navigator as any).userLanguage || 'en').split('-')[0];
    const candidates: string[] = [];
    if (stored) candidates.push(stored);
    if (navLang) candidates.push(navLang);
    const supported = ['en','te','hi','kn','ta','ml'];
    const pick = (candidates.find(c => supported.includes(c)) || 'en') as LocaleCode;
    setLocaleState(pick);
    loadLocale(pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLocale = (l: LocaleCode) => {
    localStorage.setItem(LOCALE_KEY, l);
    setLocaleState(l);
    loadLocale(l);
  };

  const t = (key: string) => {
    return translations[key] || (translations && (translations as any)[key]) || key;
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, translations }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
};

// Utility to translate DOM elements with data-i18n attributes
export function applyTranslationsToDOM(translations: Translations) {
  if (typeof document === 'undefined') return;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-i18n]'));
  nodes.forEach(node => {
    const key = node.getAttribute('data-i18n');
    if (!key) return;
    const text = (translations[key] || (translations as any)[key] || key) as string;
    if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
      (node as HTMLInputElement).placeholder = text;
    } else {
      node.textContent = text;
    }
  });
}

export default I18nContext;
