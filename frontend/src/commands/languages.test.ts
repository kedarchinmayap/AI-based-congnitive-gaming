import { describe, expect, it } from 'vitest'
import { LOCALE_CODES } from '../i18n'
import { LOCALE_BCP47, toRecognitionLanguage } from './languages'

describe('recognition language tags', () => {
  it('maps every registered locale to a BCP-47 tag', () => {
    expect(Object.keys(LOCALE_BCP47)).toHaveLength(LOCALE_CODES.length)
    for (const code of LOCALE_CODES) {
      expect(toRecognitionLanguage(code)).toMatch(/^[a-z]{2,3}-[A-Z]{2}$/)
    }
  })

  it('uses regional tags for the main languages', () => {
    expect(toRecognitionLanguage('en')).toBe('en-US')
    expect(toRecognitionLanguage('hi')).toBe('hi-IN')
    expect(toRecognitionLanguage('ur')).toBe('ur-PK')
    expect(toRecognitionLanguage('pt')).toBe('pt-PT')
    expect(toRecognitionLanguage('zh')).toBe('zh-CN')
  })

  it('preserves explicit tags passed by callers', () => {
    expect(toRecognitionLanguage('en-GB')).toBe('en-GB')
  })
})
