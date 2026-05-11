import {getCurrentLocale} from './locale';

export function formatMoney(amount: string, currencyCode: string, locale = getCurrentLocale()) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 2
  }).format(Number(amount));
}
