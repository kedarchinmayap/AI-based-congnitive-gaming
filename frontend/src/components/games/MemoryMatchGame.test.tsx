import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { MemoryMatchGame } from './MemoryMatchGame'
import { memoryChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'memory-match')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(memoryChallenge)
  const user = userEvent.setup()
  renderInRouter(<MemoryMatchGame game={game} recommendedDifficulty="easy" />)
  expect(await screen.findByText('Fruit Pairs')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('MemoryMatchGame', () => {
  it('shows the instructions before starting', async () => {
    installGameFetch(memoryChallenge)
    renderInRouter(<MemoryMatchGame game={game} recommendedDifficulty="easy" />)

    expect(await screen.findByText('Fruit Pairs')).toBeTruthy()
    expect(screen.getByText(/find the matching pairs/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts a session and shows face-down cards', async () => {
    const fetchMock = installGameFetch(memoryChallenge)
    const user = userEvent.setup()
    renderInRouter(<MemoryMatchGame game={game} recommendedDifficulty="easy" />)
    await user.click(await screen.findByRole('button', { name: /start playing/i }))

    expect(await screen.findByTestId('memory-card-a1')).toBeTruthy()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/sessions'))).toBe(true)
  })

  it('reaches the results screen after matching every pair', async () => {
    const user = await startGame()
    for (const id of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
      await user.click(screen.getByTestId(`memory-card-${id}`))
    }

    expect(await screen.findByText('Practice score')).toBeTruthy()
    expect(screen.getByRole('button', { name: /play again/i })).toBeTruthy()
  })

  it('gives encouraging feedback for a mismatched pair', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('memory-card-a1'))
    await user.click(screen.getByTestId('memory-card-b1'))

    expect(await screen.findByText(/not a match this time/i)).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('records at least one second for a very quick completion', async () => {
    const fetchMock = installGameFetch(memoryChallenge)
    const user = userEvent.setup()
    renderInRouter(<MemoryMatchGame game={game} recommendedDifficulty="easy" />)
    await user.click(await screen.findByRole('button', { name: /start playing/i }))

    for (const id of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
      await user.click(await screen.findByTestId(`memory-card-${id}`))
    }

    expect(await screen.findByText('Practice score')).toBeTruthy()
    const completeCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/complete'))
    const body = JSON.parse(String(completeCall?.[1]?.body ?? '{}'))
    expect(body.duration_seconds).toBeGreaterThanOrEqual(1)
  })

  it('pauses and resumes without losing the board', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('memory-card-a1')).toBeTruthy()
  })
})
