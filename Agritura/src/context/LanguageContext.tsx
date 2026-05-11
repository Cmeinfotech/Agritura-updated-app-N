import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import {setStorefrontLanguage} from '../api/shopifyClient';
import {translations, type Lang} from '../i18n/translations';
import {getLocaleForLang, setAppLanguage} from '../utils/locale';

const LANG_KEY = 'app_lang';

type LanguageContextValue = {
  lang: Lang;
  locale: string;
  initialized: boolean;
  hasSelectedLanguage: boolean;
  setLang: (lang: Lang) => Promise<void>;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export function LanguageProvider({children}: {children: React.ReactNode}) {
  const [lang, setLangState] = useState<Lang>('en');
  const [initialized, setInitialized] = useState(false);
  const [hasSelectedLanguage, setHasSelectedLanguage] = useState(false);

  useEffect(() => {
    const restore = async () => {
      const stored = await AsyncStorage.getItem(LANG_KEY);
      if (stored === 'en' || stored === 'de' || stored === 'it') {
        setLangState(stored);
        setHasSelectedLanguage(true);
      }
      setInitialized(true);
    };
    restore();
  }, []);

  useEffect(() => {
    const storefrontLang = lang.toUpperCase() as 'EN' | 'DE' | 'IT';
    setStorefrontLanguage(storefrontLang);
    setAppLanguage(lang);
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      locale: getLocaleForLang(lang),
      initialized,
      hasSelectedLanguage,
      setLang: async next => {
        setLangState(next);
        setHasSelectedLanguage(true);
        await AsyncStorage.setItem(LANG_KEY, next);
      },
      t: key => translations[lang][key] ?? key
    }),
    [hasSelectedLanguage, initialized, lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside LanguageProvider');
  }
  return ctx;
}
