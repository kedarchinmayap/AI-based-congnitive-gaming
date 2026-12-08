import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../i18n'
import { VOICE_PREFERENCE_KEY, VoiceProvider } from './VoiceProvider'
import { useVoice } from './useVoice'
import { installSpeechMock } from './testUtils'

function Probe() {
  const { supported, enabled, speaking, setEnabled, speak, stop } = useVoice()
  return (
    <>
      <output data-testid="supported">{String(supported)}</output>
      <output data-testid="enabled">{String(enabled)}</output>
      <output data-testid="speaking">{String(speaking)}</output>
      <button type="button" onClick={() => setEnabled(!enabled)}>
        toggle
      </button>
      <button type="button" onClick={() => speak('Hello from the test.')}>
        speak
      </button>
      <button type="button" onClick={stop}>
        stop
      </button>
    </>
  )
}

function renderVoice() {
  return render(
    <LocaleProvider initialLocale="en">
      <VoiceProvider>
        <Probe />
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

describe('VoiceProvider', () => {
  it('stays disabled when the browser has no speech support', async () => {
    const user = userEvent.setup()
    renderVoice()

    expect(screen.getByTestId('supported').textContent).toBe('false')
    expect(screen.getByTestId('enabled').textContent).toBe('false')

    await user.click(screen.getByRole('button', { name: 'toggle' }))
    expect(screen.getByTestId('enabled').textContent).toBe('false')

    window.localStorage.setItem(VOICE_PREFERENCE_KEY, 'true')
    await user.click(screen.getByRole('button', { name: 'speak' }))
    expect(screen.getByTestId('speaking').textContent).toBe('false')
  })

  it('does not speak until the patient opts in', async () => {
    const { spoken } = installSpeechMock()
    const user = userEvent.setup()
    renderVoice()

    expect(screen.getByTestId('supported').textContent).toBe('true')
    expect(screen.getByTestId('enabled').textContent).toBe('false')

    await user.click(screen.getByRole('button', { name: 'speak' }))
    expect(spoken).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'toggle' }))
    await user.click(screen.getByRole('button', { name: 'speak' }))

    expect(spoken).toHaveLength(1)
    expect(spoken[0].text).toBe('Hello from the test.')
    expect(spoken[0].lang).toBe('en')
    expect(spoken[0].voice?.lang).toBe('en-US')
    expect(screen.getByTestId('speaking').textContent).toBe('true')
    expect(window.localStorage.getItem(VOICE_PREFERENCE_KEY)).toBe('true')
  })

  it('restores the saved opt-in and stops speech on request', async () => {
    const { synth, spoken } = installSpeechMock()
    window.localStorage.setItem(VOICE_PREFERENCE_KEY, 'true')
    const user = userEvent.setup()
    renderVoice()

    expect(screen.getByTestId('enabled').textContent).toBe('true')

    await user.click(screen.getByRole('button', { name: 'speak' }))
    expect(spoken).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'stop' }))
    expect(synth.cancel).toHaveBeenCalled()
    expect(screen.getByTestId('speaking').textContent).toBe('false')
  })

  it('persists opting out and cancels any current speech', async () => {
    const { synth } = installSpeechMock()
    window.localStorage.setItem(VOICE_PREFERENCE_KEY, 'true')
    const user = userEvent.setup()
    renderVoice()

    await user.click(screen.getByRole('button', { name: 'toggle' }))

    expect(screen.getByTestId('enabled').textContent).toBe('false')
    expect(window.localStorage.getItem(VOICE_PREFERENCE_KEY)).toBe('false')
    expect(synth.cancel).toHaveBeenCalled()
  })
})
