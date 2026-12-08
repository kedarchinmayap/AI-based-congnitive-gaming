/**
 * Pure message lookup. No React dependency, so non-React modules (the API
 * client and AuthContext) can use the same translations via the active-locale
 * store that LocaleProvider keeps in sync.
 *
 * Fallback policy: look in the requested locale, then in English, then return
 * the key itself if it is not in the catalogue. Missing translations are
 * deliberately not disguised as AI-generated or professionally reviewed.
 */
import { en } from './messages/en'
import { otherLocales } from './messages/otherLocales'
import { DEFAULT_LOCALE, type LocaleCode } from './registry'
import type { LocaleDictionary, PluralBaseKey, TranslationKey, TranslationValues } from './types'

export const catalogues: Record<LocaleCode, LocaleDictionary> = {
  en,
  ...otherLocales,
}

let activeLocale: LocaleCode = DEFAULT_LOCALE

export function setActiveLocale(code: LocaleCode): void {
  activeLocale = code
}

export function getActiveLocale(): LocaleCode {
  return activeLocale
}

function interpolate(template: string, values?: TranslationValues): string {
  if (!values) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name]
    return value === undefined ? match : String(value)
  })
}

export function formatMessage(
  locale: LocaleCode,
  key: TranslationKey,
  values?: TranslationValues,
): string {
  const template = catalogues[locale]?.[key] ?? en[key]
  if (template === undefined) return key
  return interpolate(template, values)
}

/** Message lookup using the locale last set by LocaleProvider. */
export function translateActive(key: TranslationKey, values?: TranslationValues): string {
  return formatMessage(getActiveLocale(), key, values)
}

/**
 * Intl-aware plural lookup. A locale-specific `few`/`many` form is used when
 * present; otherwise English (or the locale's `other` form) is the fallback.
 */
export function formatPlural(
  locale: LocaleCode,
  base: PluralBaseKey,
  count: number,
  values?: TranslationValues,
): string {
  const category = new Intl.PluralRules(locale).select(count)
  const specialised = `${base}.${category}` as TranslationKey
  if (catalogues[locale]?.[specialised] === undefined) {
    return formatMessage(DEFAULT_LOCALE, specialised, { ...values, count })
  }
  return formatMessage(locale, specialised, { ...values, count })
}
