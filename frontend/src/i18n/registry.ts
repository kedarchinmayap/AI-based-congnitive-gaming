/**
 * The single source of truth for the languages this app supports.
 *
 * `preferred_language` is a free-text field on the backend, so values coming
 * from the API may be a code ("hi"), an English label ("Hindi") or a native
 * script name ("हिन्दी"). `normalizeLocale` accepts all three shapes and falls
 * back to English for anything unrecognised.
 */

export const LOCALE_CODES = [
  'en',
  'hi',
  'kn',
  'te',
  'ta',
  'ml',
  'bn',
  'mr',
  'gu',
  'pa',
  'ur',
  'or',
  'es',
  'fr',
  'de',
  'pt',
  'ar',
  'zh',
  'ja',
] as const

export type LocaleCode = (typeof LOCALE_CODES)[number]

export type TextDirection = 'ltr' | 'rtl'

export interface LocaleDefinition {
  code: LocaleCode
  /** English label, used for backend compatibility and accessibility labels. */
  label: string
  /** Endonym, always rendered in the language's own script. */
  nativeName: string
  dir: TextDirection
  script: string
}

export const DEFAULT_LOCALE: LocaleCode = 'en'

export const LOCALES: readonly LocaleDefinition[] = [
  { code: 'en', label: 'English', nativeName: 'English', dir: 'ltr', script: 'Latin' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', script: 'Devanagari' },
  { code: 'kn', label: 'Kannada', nativeName: 'ಕನ್ನಡ', dir: 'ltr', script: 'Kannada' },
  { code: 'te', label: 'Telugu', nativeName: 'తెలుగు', dir: 'ltr', script: 'Telugu' },
  { code: 'ta', label: 'Tamil', nativeName: 'தமிழ்', dir: 'ltr', script: 'Tamil' },
  { code: 'ml', label: 'Malayalam', nativeName: 'മലയാളം', dir: 'ltr', script: 'Malayalam' },
  { code: 'bn', label: 'Bengali', nativeName: 'বাংলা', dir: 'ltr', script: 'Bengali' },
  { code: 'mr', label: 'Marathi', nativeName: 'मराठी', dir: 'ltr', script: 'Devanagari' },
  { code: 'gu', label: 'Gujarati', nativeName: 'ગુજરાતી', dir: 'ltr', script: 'Gujarati' },
  { code: 'pa', label: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', dir: 'ltr', script: 'Gurmukhi' },
  { code: 'ur', label: 'Urdu', nativeName: 'اردو', dir: 'rtl', script: 'Arabic' },
  { code: 'or', label: 'Odia', nativeName: 'ଓଡ଼ିଆ', dir: 'ltr', script: 'Odia' },
  { code: 'es', label: 'Spanish', nativeName: 'Español', dir: 'ltr', script: 'Latin' },
  { code: 'fr', label: 'French', nativeName: 'Français', dir: 'ltr', script: 'Latin' },
  { code: 'de', label: 'German', nativeName: 'Deutsch', dir: 'ltr', script: 'Latin' },
  { code: 'pt', label: 'Portuguese', nativeName: 'Português', dir: 'ltr', script: 'Latin' },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية', dir: 'rtl', script: 'Arabic' },
  { code: 'zh', label: 'Chinese', nativeName: '中文', dir: 'ltr', script: 'Han' },
  { code: 'ja', label: 'Japanese', nativeName: '日本語', dir: 'ltr', script: 'Japanese' },
]

const byCode = new Map<LocaleCode, LocaleDefinition>(LOCALES.map((locale) => [locale.code, locale]))

/** English labels and native names are accepted because the API field is free text. */
const aliases = new Map<string, LocaleCode>()
for (const locale of LOCALES) {
  aliases.set(locale.code, locale.code)
  aliases.set(locale.label.toLocaleLowerCase(), locale.code)
  aliases.set(locale.nativeName.toLocaleLowerCase(), locale.code)
}
// Common regional and legacy spellings seen in free-text profile fields.
for (const [alias, code] of [
  ['en-us', 'en'],
  ['en-gb', 'en'],
  ['hindi', 'hi'],
  ['bengali', 'bn'],
  ['punjabi', 'pa'],
  ['pt-br', 'pt'],
  ['zh-cn', 'zh'],
  ['chinese', 'zh'],
  ['japanese', 'ja'],
] as const) {
  if (!aliases.has(alias)) aliases.set(alias, code)
}

export function getLocale(code: LocaleCode): LocaleDefinition {
  return byCode.get(code) ?? byCode.get(DEFAULT_LOCALE)!
}

/** Find a supported locale from a code, English label or native-script name. */
export function normalizeLocale(value: string | null | undefined): LocaleCode | null {
  if (!value) return null
  const cleaned = value.trim().toLocaleLowerCase()
  if (!cleaned) return null
  const regionStripped = cleaned.split(/[-_]/)[0]
  return aliases.get(cleaned) ?? aliases.get(regionStripped) ?? null
}

/** Resolve an API value to a supported code, defaulting to English. */
export function resolveLocale(value: string | null | undefined): LocaleCode {
  return normalizeLocale(value) ?? DEFAULT_LOCALE
}

export function isRtl(code: LocaleCode): boolean {
  return getLocale(code).dir === 'rtl'
}

/** The English label is sent to the existing content API to preserve its contract. */
export function contentLanguage(code: LocaleCode): string {
  return getLocale(code).label
}

/** Display name used in the UI; unrecognised API values are shown verbatim. */
export function displayLanguageName(value: string | null | undefined): string {
  if (!value?.trim()) return getLocale(DEFAULT_LOCALE).nativeName
  return getLocale(resolveLocale(value)).nativeName
}
