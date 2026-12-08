import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMMAND_CONSENT_KEY, RECOGNITION_MODE_KEY } from '../../commands'
import { installRecognitionMock } from '../../commands/testUtils'
import { games } from '../../data/sampleData'
import { NumberTrailGame } from './NumberTrailGame'
import { numberChallenge } from './testFixtures'
import { installGameFetch, renderInRouter } from './testUtils'

const game = games.find((item) => item.id === 'number-trail')!

function renderNumberGame() {
  installGameFetch(numberChallenge)
  return renderInRouter(<NumberTrailGame game={game} recommendedDifficulty="hard" />)
}

async function startGame(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText('Number Path')
  await user.click(screen.getByRole('button', { name: /start playing/i }))
  await screen.findByRole('button', { name: /^pause$/i })
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('GameShell spoken commands', () => {
  it('hides the microphone when speech recognition is unavailable', async () => {
    renderNumberGame()

    expect(await screen.findByText('Number Path')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /voice commands/i })).toBeNull()
  })

  it('asks for consent before starting the microphone', async () => {
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    expect(screen.getByRole('dialog', { name: /use your voice/i })).toBeTruthy()
    expect(mock.instance).toBeNull()

    await user.click(screen.getByRole('button', { name: /allow microphone/i }))

    expect(mock.instance).not.toBeNull()
    expect(mock.instance?.start).toHaveBeenCalledTimes(1)
    expect(window.localStorage.getItem(COMMAND_CONSENT_KEY)).toBe('granted')
    expect(screen.getByRole('button', { name: /stop listening/i })).toBeTruthy()
    expect(screen.getByText(/say “start”/i)).toBeTruthy()
  })

  it('lets the patient decline the microphone without starting it', async () => {
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    await user.click(screen.getByRole('button', { name: /not now/i }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mock.instance).toBeNull()
    expect(window.localStorage.getItem(COMMAND_CONSENT_KEY)).toBeNull()
  })

  it('starts the activity when the patient says “start”', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    mock.emitResult('start')

    expect(await screen.findByRole('button', { name: /^pause$/i })).toBeTruthy()
    expect(screen.getByTestId('number-item-n1')).toBeTruthy()
  })

  it('selects a spoken answer through the game adapter', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await startGame(user)
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    mock.emitResult('one')

    expect(await screen.findByText(/that is right — keep going/i)).toBeTruthy()
    expect((screen.getByTestId('number-item-n1') as HTMLButtonElement).disabled).toBe(true)
  })

  it('pauses the activity with a spoken command', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await startGame(user)
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    mock.emitResult('pause')

    expect(await screen.findByText('Taking a break')).toBeTruthy()
  })

  it('shows a gentle alert when microphone permission is denied', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    mock.emitError('not-allowed')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(/microphone access is blocked/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /try the microphone again/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /start listening for voice commands/i })).toBeTruthy()
  })

  it.each([
    [
      'service-not-allowed',
      'Your browser is not allowing speech recognition. You can still play using the buttons, or try another browser.',
    ],
    [
      'audio-capture',
      'No microphone was found. Check that a microphone is connected, or you can still play using the buttons.',
    ],
    [
      'language-not-supported',
      "This language is not supported by your browser's speech recognition. You can still play using the buttons, or choose another language in Settings.",
    ],
    [
      'service-not-available',
      'Speech recognition is not available right now. You can still play using the buttons, or try again later.',
    ],
    [
      'network',
      "Your browser's speech recognition service could not be reached. Check your internet connection or try another browser. You can still play using the buttons.",
    ],
    ['unexpected-browser-error', 'Voice commands stopped. You can still play using the buttons.'],
  ])('shows a patient-friendly message for the %s error', async (code, message) => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    mock.emitError(code)

    expect(await screen.findByText(message)).toBeTruthy()
  })

  it('stops listening from the visible stop control', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    expect(screen.getByRole('button', { name: /stop listening/i })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /stop listening/i }))

    expect(mock.instance?.stop).toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /stop listening/i })).toBeNull(),
    )
    expect(screen.getByRole('button', { name: /start listening for voice commands/i })).toBeTruthy()
  })
})

describe('GameShell on-device recognition', () => {
  it('does not probe on-device availability in online mode', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    await waitFor(() => expect(mock.instance?.start).toHaveBeenCalled())
    expect(mock.instance?.processLocally).toBe(false)
    expect(mock.onDevice?.availableCalls).toEqual([])
  })

  it('starts on-device recognition when offline mode is available', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    await waitFor(() => expect(mock.instance?.start).toHaveBeenCalled())
    expect(mock.instance?.processLocally).toBe(true)
    expect(mock.onDevice?.availableCalls).toContain('en-US')
    expect(await screen.findByText('On this device')).toBeTruthy()
  })

  it('explains local processing in the offline consent panel', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    installRecognitionMock({ onDevice: { availability: 'available' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    expect(screen.getByRole('dialog', { name: /use your voice/i })).toBeTruthy()
    expect(screen.getByText(/processed on this device/i)).toBeTruthy()
  })

  it('offers a language-pack download instead of starting when the pack is missing', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'downloadable' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    const dialog = await screen.findByRole('dialog', { name: /on-device recognition/i })
    expect(within(dialog).getByText(/not on this device yet/i)).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: /download language pack/i }),
    ).toBeTruthy()
    // Missing pack must not silently start the browser service.
    expect(mock.instance).toBeNull()
  })

  it('downloads the language pack and then starts on-device recognition', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'downloadable' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    await screen.findByRole('dialog', { name: /on-device recognition/i })

    await user.click(screen.getByRole('button', { name: /download language pack/i }))
    await waitFor(() => expect(mock.onDevice?.installCalls).toEqual(['en-US']))

    const startButton = await screen.findByRole('button', { name: 'Start listening' })
    await user.click(startButton)

    await waitFor(() => expect(mock.instance?.start).toHaveBeenCalled())
    expect(mock.instance?.processLocally).toBe(true)
  })

  it('offers a finish action while a language pack is downloading', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'downloading' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    const dialog = await screen.findByRole('dialog', { name: /on-device recognition/i })
    expect(
      within(dialog).getByRole('button', { name: /finish downloading the language pack/i }),
    ).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: /check again/i })).toBeTruthy()
    expect(mock.instance).toBeNull()
  })

  it('shows a failure message when the language pack download fails', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({
      onDevice: { availability: 'downloadable', installResult: false },
    })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    await screen.findByRole('dialog', { name: /on-device recognition/i })
    await user.click(screen.getByRole('button', { name: /download language pack/i }))

    expect(
      await screen.findByText(/language pack could not be downloaded/i),
    ).toBeTruthy()
    expect(mock.instance).toBeNull()
  })

  it('never switches to online recognition without explicit confirmation', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'unavailable' } })
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    const offlineDialog = await screen.findByRole('dialog', {
      name: /on-device recognition/i,
    })
    expect(within(offlineDialog).getByText(/not available for English/i)).toBeTruthy()
    expect(mock.instance).toBeNull()

    await user.click(
      screen.getByRole('button', { name: /use online recognition instead/i }),
    )

    // A separate confirmation is required; choosing "instead" alone starts nothing.
    expect(
      await screen.findByRole('dialog', { name: /use online recognition\?/i }),
    ).toBeTruthy()
    expect(mock.instance).toBeNull()
    expect(window.localStorage.getItem(RECOGNITION_MODE_KEY)).toBe('offline')

    await user.click(
      screen.getByRole('button', { name: /^use online recognition$/i }),
    )

    await waitFor(() => expect(mock.instance?.start).toHaveBeenCalled())
    expect(mock.instance?.processLocally).toBe(false)
    expect(window.localStorage.getItem(RECOGNITION_MODE_KEY)).toBe('online')
  })

  it('explains unsupported on-device recognition and requires online consent', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    // Online recognition exists, but the on-device API does not.
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await screen.findByText('Number Path')
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )

    const dialog = await screen.findByRole('dialog', { name: /on-device recognition/i })
    expect(within(dialog).getByText(/cannot keep speech recognition on this device/i)).toBeTruthy()
    expect(mock.instance).toBeNull()

    await user.click(
      screen.getByRole('button', { name: /use online recognition instead/i }),
    )
    await user.click(
      await screen.findByRole('button', { name: /^use online recognition$/i }),
    )

    await waitFor(() => expect(mock.instance?.start).toHaveBeenCalled())
    expect(mock.instance?.processLocally).toBe(false)
  })

  it('stops listening when the activity is paused', async () => {
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock()
    const user = userEvent.setup()
    renderNumberGame()

    await startGame(user)
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    expect(screen.getByRole('button', { name: /stop listening/i })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /^pause$/i }))

    await waitFor(() => expect(mock.instance?.stop).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /stop listening/i })).toBeNull()
  })

  it('keeps spoken game commands working with on-device recognition', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const user = userEvent.setup()
    renderNumberGame()

    await startGame(user)
    await user.click(
      screen.getByRole('button', { name: /start listening for voice commands/i }),
    )
    await waitFor(() => expect(mock.instance?.processLocally).toBe(true))

    mock.emitResult('one')

    expect(await screen.findByText(/that is right — keep going/i)).toBeTruthy()
    expect((screen.getByTestId('number-item-n1') as HTMLButtonElement).disabled).toBe(true)
  })
})
