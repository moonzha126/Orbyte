import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { en, type TranslationDictionary } from '../i18n/en';
import { id } from '../i18n/id';

export type AppLanguage = 'id' | 'en';

const LANGUAGE_STORAGE_KEY = 'orbyte-language-preference';

const DICTIONARIES: Record<AppLanguage, TranslationDictionary> = {
  en,
  id,
};

function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === 'id' || raw === 'en') return raw;
  } catch {
    // Ignore restricted iframe storage errors
  }
  return 'en';
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{{${key}}}`,
  );
}

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (next: AppLanguage) => void;
  dict: TranslationDictionary;
  locale: 'id-ID' | 'en-US';
  fmt: (template: string, vars?: Record<string, string | number>) => string;
  translateStatus: (value: string) => string;
  translatePriority: (value: string) => string;
  translateRole: (value: string) => string;
  translateCategory: (value: string) => string;
  formatShortDate: (isoDate: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(readStoredLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage access errors
    }
  }, [language]);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
  }, []);

  const dict = DICTIONARIES[language];
  const locale: 'id-ID' | 'en-US' = language === 'id' ? 'id-ID' : 'en-US';

  const fmt = useCallback(
    (template: string, vars?: Record<string, string | number>) => interpolate(template, vars),
    [],
  );

  const translateStatus = useCallback(
    (value: string) => {
      const normalized = value.toLowerCase();
      const map = dict.status as Record<string, string>;
      return map[value] || map[normalized] || value;
    },
    [dict],
  );

  const translatePriority = useCallback(
    (value: string) => {
      const map = dict.priority as Record<string, string>;
      return map[value] || map[value.toLowerCase()] || value;
    },
    [dict],
  );

  const translateRole = useCallback(
    (value: string) => {
      const map = dict.roles as Record<string, string>;
      return map[value] || value;
    },
    [dict],
  );

  const translateCategory = useCallback(
    (value: string) => {
      const map = dict.categories as Record<string, string>;
      return map[value] || value;
    },
    [dict],
  );

  const formatShortDate = useCallback(
    (isoDate: string) => {
      if (!isoDate) return '—';
      const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) return isoDate;
      return parsed.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    },
    [locale],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      dict,
      locale,
      fmt,
      translateStatus,
      translatePriority,
      translateRole,
      translateCategory,
      formatShortDate,
    }),
    [
      language,
      setLanguage,
      dict,
      locale,
      fmt,
      translateStatus,
      translatePriority,
      translateRole,
      translateCategory,
      formatShortDate,
    ],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
