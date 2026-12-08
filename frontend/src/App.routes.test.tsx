import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { LocaleProvider } from './i18n'
import type { AuthResponse } from './lib/api'

const session: AuthResponse = {
  user: {
    id: 1,
    email: 'eleanor@example.com',
    created_at: '2026-01-01T00:00:00',
  },
  profile: {
    id: 1,
    full_name: 'Eleanor Hayes',
    preferred_language: 'English',
    date_of_birth: '1948-03-14',
    age: 78,
    caregiver_email: 'caregiver@example.com',
    phone: null,
    address: null,
    condition: null,
    care_plan: 'Daily cognitive stimulation',
    emergency_contact_name: null,
    emergency_contact_relation: null,
    emergency_contact_phone: null,
    created_at: '2026-01-01T00:00:00',
  },
}

interface TestAuthState {
  status: 'loading' | 'authenticated' | 'unauthenticated'
  session: AuthResponse | null
  error: string | null
}

const authenticated: TestAuthState = { status: 'authenticated', session, error: null }
const unauthenticated: TestAuthState = { status: 'unauthenticated', session: null, error: null }

function render(path: string, authState: TestAuthState = authenticated): string {
  return renderToString(
    <AuthProvider initialState={authState}>
      <LocaleProvider initialLocale="en">
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </LocaleProvider>
    </AuthProvider>,
  )
}

const routes: [path: string, heading: string][] = [
  ['/login', 'Welcome back'],
  ['/register', 'Create an account'],
  ['/dashboard', 'Good morning, Eleanor'],
  ['/games', 'Cognitive games'],
  ['/progress', 'Progress tracking'],
  ['/profile', 'Patient profile'],
  ['/settings', 'Language &amp; settings'],
]

describe('Phase 3 page rendering', () => {
  it.each(routes)('%s renders without errors', (path, heading) => {
    expect(render(path)).toContain(heading)
  })

  it('shows loading states while API data is being fetched', () => {
    expect(render('/dashboard')).toContain('Loading your dashboard…')
    expect(render('/progress')).toContain('Loading your progress…')
    expect(render('/profile')).toContain('Loading your profile…')
  })

  it('redirects unauthenticated visitors away from protected pages', () => {
    const html = render('/dashboard', unauthenticated)

    expect(html).not.toContain('Good morning')
    expect(html).not.toContain('Cognitive games')
  })

  it('uses the authenticated profile name in the dashboard greeting', () => {
    const html = render('/dashboard')
    expect(html).toContain('Good morning, Eleanor')
    expect(html).not.toContain('Good morning, Eleanor Hayes')
  })

  it('renders authentication pages without a session', () => {
    expect(render('/login', unauthenticated)).toContain('Welcome back')
    expect(render('/register', unauthenticated)).toContain('Create an account')
  })
})
