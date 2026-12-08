import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { AttentionSortGame } from './AttentionSortGame'
import { attentionChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'attention-sort')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(attentionChallenge)
  const user = userEvent.setup()
  renderInRouter(<AttentionSortGame game={game} recommendedDifficulty="medium" />)
  expect(await screen.findByText('Find the Fruit')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('AttentionSortGame', () => {
  it('shows the instructions before starting', async () => {
    installGameFetch(attentionChallenge)
    renderInRouter(<AttentionSortGame game={game} recommendedDifficulty="medium" />)

    expect(await screen.findByText('Find the Fruit')).toBeTruthy()
    expect(screen.getByText(/choose every item that is a fruit/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts and shows the item grid', async () => {
    await startGame()
    expect(screen.getByText('Fruit')).toBeTruthy()
    expect(screen.getByTestId('attention-item-i1')).toBeTruthy()
  })

  it('reaches the results screen when all targets are chosen', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('attention-item-i1'))
    await user.click(screen.getByTestId('attention-item-i2'))
    await user.click(screen.getByTestId('attention-submit'))

    expect(await screen.findByText('Practice score')).toBeTruthy()
  })

  it('gives feedback for an incorrect selection', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('attention-item-i3'))
    await user.click(screen.getByTestId('attention-submit'))

    expect(await screen.findByText(/you found 0 of 2/i)).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('pauses and resumes', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('attention-submit')).toBeTruthy()
  })
})
