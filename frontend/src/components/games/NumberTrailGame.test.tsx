import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { games } from '../../data/sampleData'
import { NumberTrailGame } from './NumberTrailGame'
import { numberChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'number-trail')!

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function startGame() {
  installGameFetch(numberChallenge)
  const user = userEvent.setup()
  renderInRouter(<NumberTrailGame game={game} recommendedDifficulty="hard" />)
  expect(await screen.findByText('Number Path')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
  return user
}

describe('NumberTrailGame', () => {
  it('shows the instructions before starting', async () => {
    installGameFetch(numberChallenge)
    renderInRouter(<NumberTrailGame game={game} recommendedDifficulty="hard" />)

    expect(await screen.findByText('Number Path')).toBeTruthy()
    expect(screen.getByText(/choose the numbers in ascending order/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /start playing/i })).toBeTruthy()
  })

  it('starts and shows the numbered buttons', async () => {
    await startGame()
    expect(screen.getByTestId('number-item-n1')).toBeTruthy()
    expect(screen.getByTestId('number-item-n2')).toBeTruthy()
  })

  it('reaches the results screen by choosing numbers in order', async () => {
    const user = await startGame()
    for (const id of ['n1', 'n2', 'n3']) {
      await user.click(screen.getByTestId(`number-item-${id}`))
    }

    expect(await screen.findByText('Practice score')).toBeTruthy()
  })

  it('gives feedback and allows going back after a wrong number', async () => {
    const user = await startGame()
    await user.click(screen.getByTestId('number-item-n2'))

    expect(await screen.findByText(/that number comes later/i)).toBeTruthy()
    await user.click(screen.getByTestId('number-item-n1'))
    expect(await screen.findByText(/keep going/i)).toBeTruthy()
    expect(screen.queryByText('Practice score')).toBeNull()
  })

  it('pauses and resumes', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    expect(await screen.findByText('Taking a break')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /continue playing/i }))
    expect(await screen.findByTestId('number-item-n1')).toBeTruthy()
  })
})
