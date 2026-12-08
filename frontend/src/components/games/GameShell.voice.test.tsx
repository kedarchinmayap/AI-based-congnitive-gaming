import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../../i18n'
import { games } from '../../data/sampleData'
import { VoiceProvider } from '../../voice'
import { installSpeechMock } from '../../voice/testUtils'
import { NumberTrailGame } from './NumberTrailGame'
import { numberChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'number-trail')!

function renderWithVoice() {
  installGameFetch(numberChallenge)
  return render(
    <LocaleProvider initialLocale="en">
      <VoiceProvider>
        <MemoryRouter>
          <NumberTrailGame game={game} recommendedDifficulty="hard" />
        </MemoryRouter>
      </VoiceProvider>
    </LocaleProvider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('GameShell voice guidance', () => {
  it('keeps the game silent until voice guidance is enabled', async () => {
    const { spoken } = installSpeechMock()
    renderWithVoice()

    expect(await screen.findByText('Number Path')).toBeTruthy()
    expect(spoken).toHaveLength(0)
  })

  it('speaks the instructions when the patient opts in', async () => {
    const { spoken, synth } = installSpeechMock()
    const user = userEvent.setup()
    renderWithVoice()

    expect(await screen.findByText('Number Path')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /turn on voice guidance/i }))

    const text = spoken.map((utterance) => utterance.text).join(' ')
    expect(text).toContain('Number Path')
    expect(text).toContain('Choose the numbers in ascending order')
    expect(spoken[0].lang).toBe('en')

    await user.click(screen.getByRole('button', { name: /turn off voice guidance/i }))
    expect(synth.cancel).toHaveBeenCalled()
  })

  it('speaks start and corrective feedback without changing game behaviour', async () => {
    const { spoken } = installSpeechMock()
    const user = userEvent.setup()
    renderWithVoice()

    expect(await screen.findByText('Number Path')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /turn on voice guidance/i }))
    await user.click(screen.getByRole('button', { name: /start playing/i }))

    expect(await screen.findByRole('button', { name: /^pause$/i })).toBeTruthy()
    await waitFor(() =>
      expect(spoken.some((utterance) => utterance.text.includes('Let us begin'))).toBe(true),
    )

    await user.click(screen.getByTestId('number-item-n2'))
    expect(await screen.findByText(/that number comes later/i)).toBeTruthy()
    await waitFor(() =>
      expect(spoken.some((utterance) => utterance.text.includes('comes later'))).toBe(true),
    )
  })

  it('hides the voice control when speech playback is unavailable', async () => {
    installGameFetch(numberChallenge)
    renderInRouter(<NumberTrailGame game={game} recommendedDifficulty="hard" />)

    expect(await screen.findByText('Number Path')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /voice guidance/i })).toBeNull()
  })
})
