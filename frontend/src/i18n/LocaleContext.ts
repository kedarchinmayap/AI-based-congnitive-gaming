/** Locale context, hook and a safe English default for isolated components. */
import { createContext, useContext } from 'react'
import { createFormatters } from './formatters'
import { DEFAULT_LOCALE, getLocale } from './registry'
import { formatMessage, formatPlural } from './translate'
import type { I18nContextValue } from './types'
import type { LocaleCode } from './registry'

export function createI18nValue(
  value: LocaleCode | string,
  setLocale: I18nContextValue['setLocale'] = () => {},
): I18nContextValue {
  const locale = getLocale(typeof value === 'string' ? (value as LocaleCode) : value)
  return {
    code: locale.code,
    localeLabel: locale.label,
    nativeName: locale.nativeName,
    dir: locale.dir,
    t: (key, values) => formatMessage(locale.code, key, values),
    tp: (base, count, values) => formatPlural(locale.code, base, count, values),
    ...createFormatters(locale.code),
    setLocale,
  }
}

/** English fallback keeps components usable in tests that render them alone. */
export const defaultI18nValue = createI18nValue(DEFAULT_LOCALE)

export const LocaleContext = createContext<I18nContextValue>(defaultI18nValue)

export function useI18n(): I18nContextValue {
  return useContext(LocaleContext)
}
