import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LanguagePicker } from '../components/ui/LanguagePicker'
import { AuthProvider } from '../context/AuthContext'
import type { AuthResponse } from '../lib/api'
import { LocaleProvider } from './LocaleProvider'
import { useI18n } from './LocaleContext'
import { setActiveLocale } from './translate'
import {
  LOCALES,
  LOCALE_CODES,
  contentLanguage,
  displayLanguageName,
  isRtl,
  normalizeLocale,
  resolveLocale,
} from './registry'
import { formatMessage } from './translate'

afterEach(() => {
  cleanup()
  setActiveLocale('en')
  document.documentElement.lang = ''
  document.documentElement.dir = ''
})

describe('locale registry', () => {
  it('registers exactly the 19 supported languages', () => {
    expect(LOCALE_CODES).toHaveLength(19)
    expect(LOCALES.map((locale) => locale.code)).toEqual([...LOCALE_CODES])
  })

  it('marks only Urdu and Arabic as right-to-left', () => {
    expect(LOCALES.filter((locale) => isRtl(locale.code)).map((locale) => locale.code)).toEqual([
      'ur',
      'ar',
    ])
  })

  it('accepts codes, English labels and native-script names', () => {
    expect(normalizeLocale('hi')).toBe('hi')
    expect(normalizeLocale('Hindi')).toBe('hi')
    expect(normalizeLocale('हिन्दी')).toBe('hi')
    expect(normalizeLocale('العربية')).toBe('ar')
    expect(normalizeLocale('not-a-language')).toBeNull()
    expect(resolveLocale('not-a-language')).toBe('en')
  })

  it('uses native names for display and English labels for content APIs', () => {
    expect(displayLanguageName('kn')).toBe('ಕನ್ನಡ')
    expect(displayLanguageName('Español')).toBe('Español')
    expect(contentLanguage('hi')).toBe('Hindi')
  })
})

describe('message fallback', () => {
  it('falls back to English for keys missing from a partial catalogue', () => {
    expect(
      formatMessage('hi', 'settings.language.current', { language: 'हिन्दी' }),
    ).toBe('Current language: हिन्दी')
  })

  it('keeps translated keys in their own script', () => {
    expect(formatMessage('hi', 'common.save')).toBe('बदलाव सहेजें')
  })
})

function LocaleProbe() {
  const { code, nativeName } = useI18n()
  return <span>{`${code}:${nativeName}`}</span>
}

describe('LocaleProvider', () => {
  it('sets the document language and direction', () => {
    render(
      <LocaleProvider initialLocale="ur">
        <LocaleProbe />
      </LocaleProvider>,
    )
    expect(document.documentElement.lang).toBe('ur')
    expect(document.documentElement.dir).toBe('rtl')
    expect(screen.getByText('ur:اردو')).toBeTruthy()
  })

  it('restores a native-script preference from the session', () => {
    const session: AuthResponse = {
      user: { id: 1, email: 'e@example.com', created_at: '2026-01-01T00:00:00' },
      profile: {
        id: 1,
        full_name: 'Eleanor Hayes',
        preferred_language: 'हिन्दी',
        date_of_birth: null,
        age: null,
        caregiver_email: null,
        phone: null,
        address: null,
        condition: null,
        care_plan: null,
        emergency_contact_name: null,
        emergency_contact_relation: null,
        emergency_contact_phone: null,
        created_at: '2026-01-01T00:00:00',
      },
    }

    render(
      <AuthProvider initialState={{ status: 'authenticated', session, error: null }}>
        <LocaleProvider>
          <LocaleProbe />
        </LocaleProvider>
      </AuthProvider>,
    )
    expect(screen.getByText('hi:हिन्दी')).toBeTruthy()
    expect(document.documentElement.lang).toBe('hi')
    expect(document.documentElement.dir).toBe('ltr')
  })
})

describe('LanguagePicker', () => {
  it('shows native script names and returns canonical codes', () => {
    let selected = ''
    render(
      <LocaleProvider initialLocale="en">
        <LanguagePicker
          id="test-language"
          label="Preferred language"
          value="en"
          onChange={(code) => {
            selected = code
          }}
        />
      </LocaleProvider>,
    )

    const picker = screen.getByLabelText('Preferred language') as HTMLSelectElement
    expect(screen.getByRole('option', { name: 'हिन्दी' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'العربية' })).toBeTruthy()
    fireEvent.change(picker, { target: { value: 'ta' } })
    expect(selected).toBe('ta')
  })
})
