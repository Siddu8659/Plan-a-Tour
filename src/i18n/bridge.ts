import { applyTranslationsToDOM } from '.';

const parseLocale = (l: string | null) => {
  if (!l) return 'en';
  const code = l.split('-')[0];
  const supported = ['en','te','hi','kn','ta','ml'];
  return supported.includes(code) ? code : 'en';
};

const loadAndApply = async (locale: string) => {
  try {
    const mod = await import(`../locales/${locale}.json`);
    const tr = mod.default as Record<string,string>;
    applyTranslationsToDOM(tr);
  } catch (e) {
    const mod = await import(`../locales/en.json`);
    applyTranslationsToDOM(mod.default as Record<string,string>);
  }
};

// On first load apply stored or navigator language
const init = () => {
  const stored = localStorage.getItem('locale:preferred');
  const nav = (navigator.language || (navigator as any).userLanguage || 'en').split('-')[0];
  const pick = stored || nav || 'en';
  loadAndApply(parseLocale(pick));
};

window.addEventListener('locale:change', (e: any) => {
  const val = e.detail || e;
  loadAndApply(parseLocale(val));
});

init();
