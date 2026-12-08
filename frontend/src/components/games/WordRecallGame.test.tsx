import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { WordRecallGame } from './WordRecallGame'
import { wordChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'word-recall')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(wordChallenge)
  const user = userEvent.setup()
  renderInRouter(<WordRecallGame game={game} language="English" recommendedDifficulty="easy" />)
  expect(await screen.findByText('Word Partners')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('WordRecallGame', () => {
  it('shows the instructions and prompt language before starting', async () => {
    installGameFetch(wordChallenge)
    renderInRouter(<WordRecallGame game={game} language="English" recommendedDifficulty="easy" />)

    expect(await screen.findByText('Word Partners')).toBeTruthy()
    expect(screen.getByText(/choose the word that goes with the prompt/i)).toBeTruthy()
    expect(screen.getByText(/word language: english/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts and shows the prompt word', async () => {
    await startGame()
    expect(screen.getByText('Sun')).toBeTruthy()
    expect(screen.getByTestId('word-option-1')).toBeTruthy()
  })

  it('reaches the results screen with the related word', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('word-option-1'))

    expect(await screen.findByText('Practice score')).toBeTruthy()
  })

  it('gives feedback for an unrelated word', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('word-option-0'))

    expect(await screen.findByText(/not this time/i)).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('pauses and resumes', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('word-option-1')).toBeTruthy()
  })
})
