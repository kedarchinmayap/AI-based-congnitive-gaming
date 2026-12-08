import type { ReactNode } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { LocaleProvider } from '../../i18n'
import type {
  ChallengeResponse,
  GameRecommendations,
  SessionResponse,
} from '../../lib/api'

/** Mock every API call a game makes, with no real network access. */
export function installGameFetch(
  challenge: ChallengeResponse,
  recommendations: GameRecommendations = {},
) {
  const session: SessionResponse = {
    id: 7,
    game_type: challenge.game_type,
    game_name: challenge.title,
    difficulty: challenge.difficulty,
    score: null,
    duration_seconds: 0,
    completed: false,
    started_at: '2026-01-01T00:00:00',
    completed_at: null,
  }

  const fetchMock = vi.fn(
    (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input)
      let body: unknown = {}

      if (url.includes('/games/challenges')) {
        body = challenge
      } else if (url.includes('/games/recommendations')) {
        body = recommendations
      } else if (url.includes('/complete')) {
        body = { ...session, score: 900, completed: true, duration_seconds: 42 }
      } else if (url.includes('/sessions') && init?.method === 'POST') {
        body = session
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => body,
      } as Response)
    },
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Exact-English game tests run under a controlled locale. */
export function renderInRouter(ui: ReactNode) {
  return render(
    <LocaleProvider initialLocale="en">
      <MemoryRouter>{ui}</MemoryRouter>
    </LocaleProvider>,
  )
}
