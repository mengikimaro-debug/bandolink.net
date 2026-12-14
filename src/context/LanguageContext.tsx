import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  LANGUAGE_STORAGE_KEY,
  normalizeLocale,
  resolveInitialLocale,
  type Locale,
} from '../lib/i18n';

interface LanguageContextValue {
  lang: Locale;
  setLang: (next: Locale) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Locale>(() => {
    if (typeof window === 'undefined') return 'sw';
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    } catch {
      stored = null;
    }
    return resolveInitialLocale(window.location.search, stored);
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage quota errors
    }
  }, [lang]);

  const setLang = useCallback((next: Locale) => {
    setLangState(normalizeLocale(next));
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'sw' ? 'en' : 'sw'));
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}

interface LanguageToggleProps {
  variant?: 'dark' | 'light';
}

export function LanguageToggle({ variant = 'dark' }: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  const containerClass =
    variant === 'dark'
      ? 'inline-flex items-center p-0.5 rounded-lg bg-smoke-800/80 border border-smoke-500/35'
      : 'inline-flex items-center p-0.5 rounded-lg bg-smoke-100 border border-smoke-200';

  const activeClass =
    variant === 'dark'
      ? 'bg-ace-300 text-[#12181D] font-semibold'
      : 'bg-ace-700 text-white font-semibold shadow-sm';

  const inactiveClass =
    variant === 'dark'
      ? 'text-smoke-200 hover:text-white'
      : 'text-smoke-600 hover:text-ace-950';

  return (
    <div
      role="group"
      aria-label={lang === 'en' ? 'Language selector' : 'Chagua lugha'}
      className={`${containerClass} shrink-0`}
    >
      <button
        type="button"
        onClick={() => setLang('sw')}
        aria-pressed={lang === 'sw'}
        className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          lang === 'sw' ? activeClass : inactiveClass
        }`}
      >
        SW
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          lang === 'en' ? activeClass : inactiveClass
        }`}
      >
        EN
      </button>
    </div>
  );
}
