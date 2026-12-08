import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../context/AuthContext'
import { LocaleProvider } from '../i18n'
import type { AuthResponse, ChallengeResponse } from '../lib/api'
import { GamePage } from './GamePage'
import { memoryChallenge } from '../components/games/testFixtures'
import { installGameFetch } from '../components/games/testUtils'

const session: AuthResponse = {
  user: { id: 1, email: 'eleanor@example.com', created_at: '2026-01-01T00:00:00' },
  profile: {
    id: 1,
    full_name: 'Eleanor Hayes',
    preferred_language: 'English',
    date_of_birth: '1948-03-14',
    age: 78,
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

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderPage(path: string, challenge: ChallengeResponse = memoryChallenge) {
  const fetchMock = installGameFetch(challenge, { 'memory-match': 'easy' })
  const view = render(
    <AuthProvider initialState={{ status: 'authenticated', session, error: null }}>
      <LocaleProvider initialLocale="en">
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/games/:gameId" element={<GamePage />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </AuthProvider>,
  )
  return { fetchMock, view }
}

describe('GamePage', () => {
  it('resolves a known id to the matching playable game', async () => {
    const { fetchMock } = renderPage('/games/memory-match')

    expect(await screen.findByText('Fruit Pairs')).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/games/recommendations')),
    ).toBe(true)

    const challengeCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/challenges'))
    expect(JSON.parse(String(challengeCall?.[1]?.body))).toMatchObject({
      game_type: 'memory-match',
      difficulty: 'easy',
    })
  })

  it('shows a friendly message and a back link for an unknown id', async () => {
    const { fetchMock } = renderPage('/games/not-a-game')

    expect(await screen.findByText(/we couldn't find that activity/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /back to games/i })).toBeTruthy()
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes('/games/challenges')),
    ).toBe(false)
  })
})
