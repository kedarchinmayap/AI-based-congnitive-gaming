/** Public surface of the dependency-free localisation layer. */
export { LocaleContext, createI18nValue, defaultI18nValue, useI18n } from './LocaleContext'
export { LocaleProvider } from './LocaleProvider'
export { createFormatters } from './formatters'
export { en } from './messages/en'
export { otherLocales } from './messages/otherLocales'
export {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_CODES,
  contentLanguage,
  displayLanguageName,
  getLocale,
  isRtl,
  normalizeLocale,
  resolveLocale,
  type LocaleCode,
  type LocaleDefinition,
  type TextDirection,
} from './registry'
export {
  catalogues,
  formatMessage,
  formatPlural,
  getActiveLocale,
  setActiveLocale,
  translateActive,
} from './translate'
export type {
  Dictionary,
  FormattingHelpers,
  I18nContextValue,
  LocaleDictionary,
  MessageCatalogue,
  PluralBaseKey,
  TranslationKey,
  TranslationValues,
} from './types'
