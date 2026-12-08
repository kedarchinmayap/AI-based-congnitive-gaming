import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMMAND_CONSENT_KEY, RECOGNITION_MODE_KEY } from '../commands'
import { installRecognitionMock } from '../commands/testUtils'
import { AuthProvider } from '../context/AuthContext'
import { LocaleProvider } from '../i18n'
import type { AuthResponse } from '../lib/api'
import { VOICE_PREFERENCE_KEY, VoiceProvider } from '../voice'
import { installSpeechMock } from '../voice/testUtils'
import { SettingsPage } from './SettingsPage'

const session: AuthResponse = {
  user: {
    id: 1,
    email: 'eleanor@example.com',
    created_at: '2026-01-01T00:00:00',
  },
  profile: {
    id: 1,
    full_name: 'Eleanor Hayes',
    preferred_language: 'English',
    date_of_birth: null,
    age: null,
    caregiver_email: null,
    phone: null,
    address: null,
    condition: null,
    care_plan: null,
    emergency_contact_name: null,
    emergency_contact_relation: null,
    emergency_contact_phone: null,
    created_at: '2026-01-01T00:00:00',
  },
}

function renderSettings() {
  return render(
    <AuthProvider initialState={{ status: 'authenticated', session, error: null }}>
      <LocaleProvider initialLocale="en">
        <VoiceProvider>
          <MemoryRouter>
            <SettingsPage />
          </MemoryRouter>
        </VoiceProvider>
      </LocaleProvider>
    </AuthProvider>,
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

describe('Settings voice guidance', () => {
  it('offers an explicit opt-in switch', async () => {
    installSpeechMock()
    const user = userEvent.setup()
    renderSettings()

    const toggle = screen.getByRole('switch', { name: /read game text aloud/i })
    expect(toggle.getAttribute('aria-checked')).toBe('false')

    await user.click(toggle)

    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(window.localStorage.getItem(VOICE_PREFERENCE_KEY)).toBe('true')
  })

  it('explains when the browser cannot speak', () => {
    renderSettings()

    expect(screen.getByText(/does not offer speech playback/i)).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })
})

describe('Settings spoken commands', () => {
  it('offers an explicit consent switch when recognition is supported', async () => {
    installSpeechMock()
    installRecognitionMock()
    const user = userEvent.setup()
    renderSettings()

    const toggle = screen.getByRole('switch', { name: /allow spoken commands/i })
    expect(toggle.getAttribute('aria-checked')).toBe('false')

    await user.click(toggle)

    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(window.localStorage.getItem(COMMAND_CONSENT_KEY)).toBe('granted')

    await user.click(toggle)

    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(window.localStorage.getItem(COMMAND_CONSENT_KEY)).toBeNull()
  })

  it('explains when the browser cannot listen', () => {
    renderSettings()

    expect(screen.getByText(/does not support spoken commands/i)).toBeTruthy()
    expect(screen.queryByRole('switch', { name: /allow spoken commands/i })).toBeNull()
  })
})

describe('Settings on-device recognition preference', () => {
  const offlineRadio = () =>
    screen.getByRole('radio', { name: /on this device \(offline\)/i }) as HTMLInputElement
  const onlineRadio = () =>
    screen.getByRole('radio', { name: /browser service \(online\)/i }) as HTMLInputElement

  it('defaults to online recognition and explains vendor processing', () => {
    installSpeechMock()
    installRecognitionMock()
    renderSettings()

    expect(onlineRadio().checked).toBe(true)
    expect(offlineRadio().checked).toBe(false)
    expect(
      screen.getByText(/speech may be sent to the browser provider/i),
    ).toBeTruthy()
  })

  it('stores an explicit offline preference and checks language availability', async () => {
    installSpeechMock()
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const user = userEvent.setup()
    renderSettings()

    await user.click(offlineRadio())

    expect(window.localStorage.getItem(RECOGNITION_MODE_KEY)).toBe('offline')
    expect(
      await screen.findByText(/on-device recognition is ready for English/i),
    ).toBeTruthy()
    expect(mock.onDevice?.availableCalls).toContain('en-US')
  })

  it('restores a saved offline preference on load', async () => {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, 'offline')
    installSpeechMock()
    installRecognitionMock({ onDevice: { availability: 'available' } })
    renderSettings()

    expect(offlineRadio().checked).toBe(true)
    expect(
      await screen.findByText(/on-device recognition is ready for English/i),
    ).toBeTruthy()
  })

  it('downloads a language pack when one is needed', async () => {
    installSpeechMock()
    const mock = installRecognitionMock({ onDevice: { availability: 'downloadable' } })
    const user = userEvent.setup()
    renderSettings()

    await user.click(offlineRadio())
    expect(await screen.findByText(/a language pack is needed for English/i)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /download language pack/i }))

    await waitFor(() => expect(mock.onDevice?.installCalls).toEqual(['en-US']))
    expect(
      await screen.findByText(/on-device recognition is ready for English/i),
    ).toBeTruthy()
  })

  it('shows a failure message when the language pack download fails', async () => {
    installSpeechMock()
    installRecognitionMock({
      onDevice: { availability: 'downloadable', installResult: false },
    })
    const user = userEvent.setup()
    renderSettings()

    await user.click(offlineRadio())
    await screen.findByRole('button', { name: /download language pack/i })
    await user.click(screen.getByRole('button', { name: /download language pack/i }))

    expect(await screen.findByText(/language pack could not be downloaded/i)).toBeTruthy()
    expect(
      screen.getByText(/a language pack is needed for English/i),
    ).toBeTruthy()
  })

  it('explains when on-device recognition is unavailable for the language', async () => {
    installSpeechMock()
    installRecognitionMock({ onDevice: { availability: 'unavailable' } })
    const user = userEvent.setup()
    renderSettings()

    await user.click(offlineRadio())

    expect(
      await screen.findByText(/not available for English in this browser/i),
    ).toBeTruthy()
    expect(screen.getByText(/choose the browser service above/i)).toBeTruthy()
  })

  it('does not switch online automatically when on-device recognition is unsupported', async () => {
    installSpeechMock()
    // Online recognition is available, but the on-device API is not.
    installRecognitionMock()
    const user = userEvent.setup()
    renderSettings()

    await user.click(offlineRadio())

    expect(
      await screen.findByText(/cannot keep speech recognition on this device/i),
    ).toBeTruthy()
    expect(offlineRadio().checked).toBe(true)
    expect(window.localStorage.getItem(RECOGNITION_MODE_KEY)).toBe('offline')
    expect(screen.getByText(/will not switch to the browser service automatically/i)).toBeTruthy()
  })
})
