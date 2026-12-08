import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { PatternPuzzleGame } from './PatternPuzzleGame'
import { patternChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'pattern-puzzle')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(patternChallenge)
  const user = userEvent.setup()
  renderInRouter(<PatternPuzzleGame game={game} recommendedDifficulty="medium" />)
  expect(await screen.findByText('Shape Sequence')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('PatternPuzzleGame', () => {
  it('shows the instructions before starting', async () => {
    installGameFetch(patternChallenge)
    renderInRouter(<PatternPuzzleGame game={game} recommendedDifficulty="medium" />)

    expect(await screen.findByText('Shape Sequence')).toBeTruthy()
    expect(screen.getByText('Look at the shapes and choose what comes next.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts and shows the pattern and options', async () => {
    await startGame()
    expect(screen.getByLabelText('Pattern sequence')).toBeTruthy()
    expect(screen.getByTestId('pattern-option-0')).toBeTruthy()
  })

  it('reaches the results screen with a correct answer', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('pattern-option-0'))

    expect(await screen.findByText('Practice score')).toBeTruthy()
    expect(screen.getByRole('button', { name: /choose another game/i })).toBeTruthy()
  })

  it('gives feedback for an incorrect answer and lets the patient try again', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('pattern-option-1'))

    expect(await screen.findByText(/not quite/i)).toBeTruthy()
    expect(screen.getByTestId('pattern-option-0')).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('loads fresh content when the difficulty changes', async () => {
    const fetchMock = installGameFetch(patternChallenge)
    const user = userEvent.setup()
    renderInRouter(<PatternPuzzleGame game={game} recommendedDifficulty="medium" />)
    await screen.findByText('Shape Sequence')

    await user.click(screen.getByRole('button', { name: 'Hard' }))

    await waitFor(() => {
      const calls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/challenges'))
      expect(calls).toHaveLength(2)
      expect(JSON.parse(String(calls[1][1]?.body)).difficulty).toBe('hard')
    })
  })

  it('pauses and resumes', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('pattern-option-0')).toBeTruthy()
  })
})
