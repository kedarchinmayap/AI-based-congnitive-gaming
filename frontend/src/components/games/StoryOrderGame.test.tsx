import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { StoryOrderGame } from './StoryOrderGame'
import { storyChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'story-order')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(storyChallenge)
  const user = userEvent.setup()
  renderInRouter(<StoryOrderGame game={game} recommendedDifficulty="medium" />)
  expect(await screen.findByText('Morning Story')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('StoryOrderGame', () => {
  it('shows the instructions before starting', async () => {
    installGameFetch(storyChallenge)
    renderInRouter(<StoryOrderGame game={game} recommendedDifficulty="medium" />)

    expect(await screen.findByText('Morning Story')).toBeTruthy()
    expect(screen.getByText('Put the sentences in the order they happened.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts and shows the sentence choices', async () => {
    await startGame()
    expect(screen.getByTestId('story-step-s0')).toBeTruthy()
    expect(screen.getByTestId('story-step-s2')).toBeTruthy()
  })

  it('reaches the results screen by choosing steps in order', async () => {
    const user = await startGame()
    for (const id of ['s0', 's1', 's2']) {
      await user.click(screen.getByTestId(`story-step-${id}`))
    }

    expect(await screen.findByText('Practice score')).toBeTruthy()
  })

  it('gives feedback and allows reordering after a wrong step', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('story-step-s2'))

    expect(await screen.findByText(/that sentence may come later/i)).toBeTruthy()
    expect(screen.getByTestId('story-down-0')).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('pauses and resumes', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('story-check')).toBeTruthy()
  })
})
