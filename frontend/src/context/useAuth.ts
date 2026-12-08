/** Auth context definition and consumer hook. */
import { createContext, useContext } from 'react'
import type { AuthResponse, RegisterPayload } from '../lib/api'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthState {
  status: AuthStatus
  session: AuthResponse | null
  error: string | null
}

export interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<boolean>
  register: (payload: RegisterPayload) => Promise<boolean>
  logout: () => Promise<void>
  refresh: () => Promise<boolean>
  updateSession: (session: AuthResponse) => void
  /** Clears a stale login/registration error while the patient corrects input. */
  clearError: () => void
  reportError: (error: unknown, setMessage: (message: string) => void) => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}

/** Used by LocaleProvider, which may render around or without an AuthProvider. */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext)
}
