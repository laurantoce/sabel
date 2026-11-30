import { DEFAULT_LANGUAGE, isAppLanguage, type AppLanguage } from './language';
import { TRANSLATIONS, type TranslationKey } from './translations';

const STORAGE_KEY = 'sabel.language';

function initialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isAppLanguage(saved)) return saved;
  } catch {
    // storage blocked: fall through to the browser language
  }
  const browser = globalThis.navigator?.language?.split('-')[0];
  return isAppLanguage(browser) ? browser : DEFAULT_LANGUAGE;
}

export const lang = $state({ current: initialLanguage() });

function applyDocumentLanguage(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang.current;
}
applyDocumentLanguage();

export function setLanguage(language: AppLanguage): void {
  lang.current = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // not persisted; still applies for this session
  }
  applyDocumentLanguage();
}

/** Reactive: reads the current language rune. */
export function t(key: TranslationKey): string {
  return TRANSLATIONS[lang.current][key] ?? TRANSLATIONS[DEFAULT_LANGUAGE][key] ?? key;
}
