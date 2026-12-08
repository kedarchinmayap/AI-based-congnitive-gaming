/** Locale state: syncs the API preference, active messages and document lang/dir. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useOptionalAuth } from '../context/useAuth'
import { createI18nValue } from './LocaleContext'
import { LocaleContext } from './LocaleContext'
import { DEFAULT_LOCALE, getLocale, resolveLocale, type LocaleCode } from './registry'
import { setActiveLocale } from './translate'

interface LocaleProviderProps {
  children: ReactNode
  /** Controlled starting locale for tests and server rendering. */
  initialLocale?: LocaleCode | string
}

export function LocaleProvider({ children, initialLocale }: LocaleProviderProps) {
  const auth = useOptionalAuth()
  const apiLanguage = auth?.session?.profile.preferred_language
  const userId = auth?.session?.user.id ?? null
  // An override is tied to the patient who chose it. Explicit changes (for
  // example from Settings) take effect immediately and are persisted by the
  // profile API; keying the override by user id prevents one patient's
  // language from leaking to the next after logout/login.
  const [override, setOverride] = useState<{ locale: LocaleCode; userId: number | null } | null>(
    null,
  )
  const base = resolveLocale(initialLocale ?? apiLanguage ?? DEFAULT_LOCALE)
  const code = override && override.userId === userId ? override.locale : base

  const setLocale = useCallback(
    (value: LocaleCode | string) => {
      const next = resolveLocale(value) ?? DEFAULT_LOCALE
      setActiveLocale(next)
      setOverride({ locale: next, userId })
    },
    [userId],
  )

  // Keep the non-React fallback store in sync, including on first render.
  useEffect(() => {
    setActiveLocale(code)
  }, [code])

  const value = useMemo(() => createI18nValue(code, setLocale), [code, setLocale])

  useEffect(() => {
    const locale = getLocale(code)
    document.documentElement.lang = locale.code
    document.documentElement.dir = locale.dir
  }, [code])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
