/** Authentication state shared by the protected pages and layout. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ApiError,
  errorMessage,
  getMe,
  loginPatient,
  logoutPatient,
  registerPatient,
  type AuthResponse,
  type RegisterPayload,
} from '../lib/api'
import { translateActive } from '../i18n'
import { AuthContext, type AuthContextValue, type AuthState } from './useAuth'

interface AuthProviderProps {
  children: ReactNode
  /** Used by tests and server rendering to provide a known session. */
  initialState?: Partial<AuthState>
}

export function AuthProvider({ children, initialState }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({
    status: initialState?.status ?? 'loading',
    session: initialState?.session ?? null,
    error: initialState?.error ?? null,
  })

  const refresh = useCallback(async (): Promise<boolean> => {
    try {
      const session = await getMe()
      setState({ status: 'authenticated', session, error: null })
      return true
    } catch (error) {
      const expired = error instanceof ApiError && error.status === 401
      setState({
        status: 'unauthenticated',
        session: null,
        error: expired ? null : errorMessage(error),
      })
      return false
    }
  }, [])

  // Server rendering and tests inject a state; the browser restores the cookie session.
  const skipRestore = initialState !== undefined
  useEffect(() => {
    if (skipRestore) return
    getMe()
      .then((restored) => setState({ status: 'authenticated', session: restored, error: null }))
      .catch((cause: unknown) => {
        const expired = cause instanceof ApiError && cause.status === 401
        setState({
          status: 'unauthenticated',
          session: null,
          error: expired ? null : errorMessage(cause),
        })
      })
  }, [skipRestore])

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    try {
      const session = await loginPatient(email, password)
      setState({ status: 'authenticated', session, error: null })
      return true
    } catch (error) {
      setState((current) => ({ ...current, error: errorMessage(error) }))
      return false
    }
  }, [])

  const register = useCallback(async (payload: RegisterPayload): Promise<boolean> => {
    try {
      const session = await registerPatient(payload)
      setState({ status: 'authenticated', session, error: null })
      return true
    } catch (error) {
      setState((current) => ({ ...current, error: errorMessage(error) }))
      return false
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutPatient()
    } catch {
      // Clear local state even when the server session is already gone.
    }
    setState({ status: 'unauthenticated', session: null, error: null })
  }, [])

  const updateSession = useCallback((session: AuthResponse) => {
    setState({ status: 'authenticated', session, error: null })
  }, [])

  const clearError = useCallback(() => {
    setState((current) => (current.error ? { ...current, error: null } : current))
  }, [])

  const reportError = useCallback(
    (error: unknown, setMessage: (message: string) => void) => {
      if (error instanceof ApiError && error.status === 401) {
        setMessage(translateActive('auth.sessionExpired'))
        void refresh()
      } else {
        setMessage(errorMessage(error))
      }
    },
    [refresh],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, logout, refresh, updateSession, clearError, reportError }),
    [state, login, register, logout, refresh, updateSession, clearError, reportError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
