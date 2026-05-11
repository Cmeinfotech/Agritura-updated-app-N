import type {Lang} from '../i18n/translations';

const LANG_TO_LOCALE: Record<Lang, string> = {
  en: 'en-US',
  de: 'de-DE',
  it: 'it-IT'
};

let currentLocale = LANG_TO_LOCALE.en;
let currentLanguage: Lang = 'en';

export function getLocaleForLang(lang: Lang) {
  return LANG_TO_LOCALE[lang] ?? LANG_TO_LOCALE.en;
}

export function setAppLanguage(lang: Lang) {
  currentLanguage = lang;
  currentLocale = getLocaleForLang(lang);
}

export function getCurrentLanguage() {
  return currentLanguage;
}

export function getCurrentLocale() {
  return currentLocale;
}

export function formatDate(value: string | number | Date, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(currentLocale, options).format(new Date(value));
}

export function formatDateTime(value: string | number | Date, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(
    currentLocale,
    options ?? {
      dateStyle: 'medium',
      timeStyle: 'short'
    }
  ).format(new Date(value));
}
