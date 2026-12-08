/**
 * Best-effort BCP-47 tags for the app's existing locale registry.
 *
 * These tags are used for both browser speech services and on-device language
 * pack checks. A tag does not imply that a browser or device offers offline
 * recognition for that language: availability is always asked of the browser
 * per language.
 */
import type { LocaleCode } from '../i18n'

export const LOCALE_BCP47: Record<LocaleCode, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  kn: 'kn-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  ml: 'ml-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  ur: 'ur-PK',
  or: 'or-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-PT',
  ar: 'ar-SA',
  zh: 'zh-CN',
  ja: 'ja-JP',
}

const byLocaleCode = new Map<string, string>(Object.entries(LOCALE_BCP47))

/**
 * Convert a registry code to a BCP-47 tag. Full tags are returned unchanged so
 * callers can pass a specific variant (for example `en-GB`) when needed.
 */
export function toRecognitionLanguage(code: string): string {
  return byLocaleCode.get(code) ?? code
}
