import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import type { ChallengeResponse } from '../../lib/api'
import { MemoryMatchGame } from './MemoryMatchGame'
import { PatternPuzzleGame } from './PatternPuzzleGame'
import { memoryChallenge, patternChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const memoryGame = games.find((item) => item.id === 'memory-match')!
const patternGame = games.find((item) => item.id === 'pattern-puzzle')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function withSource(challenge: ChallengeResponse, source: ChallengeResponse['source']): ChallengeResponse {
  return { ...challenge, source }
}

describe('Phase 5 dynamic game content', () => {
  it('shows a subtle AI-generated indicator for LLM content', async () => {
    installGameFetch(withSource(patternChallenge, 'llm'))
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)

    expect(await screen.findByText('AI-generated content')).toBeTruthy()
  })

  it('shows a subtle standard indicator for fallback content', async () => {
    installGameFetch(withSource(patternChallenge, 'fallback'))
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)

    expect(await screen.findByText('Standard content')).toBeTruthy()
  })

  it('displays a generated explanation after a correct pattern answer', async () => {
    installGameFetch(patternChallenge)
    const user = userEvent.setup()
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)
    await screen.findByText('Shape Sequence')
    await user.click(screen.getByRole('button', { name: /start playing/i }))

    await user.click(await screen.findByTestId('pattern-option-0'))

    expect(await screen.findByText('The triangle is repeated.')).toBeTruthy()
  })

  it('displays a generated explanation after a correct memory match', async () => {
    installGameFetch(memoryChallenge)
    const user = userEvent.setup()
    renderInRouter(<MemoryMatchGame game={memoryGame} recommendedDifficulty="easy" language="English" />)
    await screen.findByText('Fruit Pairs')
    await user.click(screen.getByRole('button', { name: /start playing/i }))

    await user.click(await screen.findByTestId('memory-card-a1'))
    await user.click(await screen.findByTestId('memory-card-a2'))

    expect(await screen.findByText('The two matching cards belong to the same pair.')).toBeTruthy()
  })

  it('saves the completed session with the dynamic content key', async () => {
    const fetchMock = installGameFetch(patternChallenge)
    const user = userEvent.setup()
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)
    await screen.findByText('Shape Sequence')
    await user.click(screen.getByRole('button', { name: /start playing/i }))
    await user.click(await screen.findByTestId('pattern-option-0'))

    await waitFor(() => {
      const completionCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/complete'))
      expect(completionCall).toBeTruthy()
      expect(JSON.parse(String(completionCall?.[1]?.body)).content_key).toBe('pattern-test-1')
    })
  })

  it('keeps large touch targets on generated answer options', async () => {
    installGameFetch(patternChallenge)
    const user = userEvent.setup()
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)
    await screen.findByText('Shape Sequence')
    await user.click(screen.getByRole('button', { name: /start playing/i }))

    const option = await screen.findByTestId('pattern-option-0')
    expect(option.className).toContain('min-h-14')
  })

  it('shows a clear error state when challenge loading fails', async () => {
    const fetchMock = vi.fn(
      (input: string | URL | Request): Promise<Response> => {
        const url = String(input)
        if (url.includes('/games/challenges')) {
          return Promise.resolve({
            ok: false,
            status: 503,
            json: async () => ({ detail: 'Provider unavailable' }),
          } as Response)
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({}),
        } as Response)
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    renderInRouter(<PatternPuzzleGame game={patternGame} recommendedDifficulty="medium" />)

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy()
  })
})
