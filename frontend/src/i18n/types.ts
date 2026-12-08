/** Shared types for the dependency-free localisation layer. */
import type { en } from './messages/en'
import type { LocaleCode } from './registry'

export type TranslationKey = keyof typeof en

/** English is the complete dictionary; every other locale is partial. */
export type Dictionary = { [Key in TranslationKey]: string }
export type LocaleDictionary = Partial<Dictionary>

export type TranslationValues = Record<string, string | number>

type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

/** Only keys that define Intl plural forms can be passed to `tp`. */
export type PluralBaseKey = TranslationKey extends infer Key
  ? Key extends `${infer Base}.${PluralCategory}`
    ? Base
    : never
  : never

export type MessageCatalogue = Record<LocaleCode, LocaleDictionary>

export interface FormattingHelpers {
  number(value: number, options?: Intl.NumberFormatOptions): string
  date(value: string | null): string
  monthYear(value: string): string
  duration(minutes: number): string
  elapsed(seconds: number): string
  percent(value: number): string
  /** Localised "3 days" / "1 day" string built from Intl plural rules. */
  plural(base: PluralBaseKey, count: number): string
}

export interface I18nContextValue extends FormattingHelpers {
  code: LocaleCode
  localeLabel: string
  nativeName: string
  dir: 'ltr' | 'rtl'
  t(key: TranslationKey, values?: TranslationValues): string
  tp(base: PluralBaseKey, count: number, values?: TranslationValues): string
  setLocale(value: LocaleCode | string): void
}
