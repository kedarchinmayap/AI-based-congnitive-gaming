import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkOnDeviceAvailability,
  installOnDeviceLanguage,
  isOnDeviceRecognitionSupported,
} from './onDeviceRecognition'
import { installRecognitionMock } from './testUtils'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('on-device feature detection', () => {
  it('reports unsupported when the browser has no recognition API', () => {
    expect(isOnDeviceRecognitionSupported()).toBe(false)
  })

  it('reports unsupported when the static methods are missing', () => {
    class MissingStatics {
      processLocally = false
    }
    vi.stubGlobal('SpeechRecognition', MissingStatics)

    expect(isOnDeviceRecognitionSupported()).toBe(false)
  })

  it('reports unsupported when processLocally is missing', () => {
    class MissingProcessLocally {
      static available = async () => 'available'
      static install = async () => true
    }
    vi.stubGlobal('SpeechRecognition', MissingProcessLocally)

    expect(isOnDeviceRecognitionSupported()).toBe(false)
  })

  it('detects a complete on-device API', () => {
    installRecognitionMock({ onDevice: { availability: 'available' } })

    expect(isOnDeviceRecognitionSupported()).toBe(true)
  })
})

describe('checkOnDeviceAvailability', () => {
  it.each(['available', 'downloadable', 'downloading', 'unavailable'] as const)(
    'reports the %s state for the requested language',
    async (availability) => {
      const mock = installRecognitionMock({ onDevice: { availability } })

      await expect(checkOnDeviceAvailability('hi-IN')).resolves.toBe(availability)
      expect(mock.onDevice?.availableCalls).toEqual(['hi-IN'])
    },
  )

  it('reports unavailable when the availability call fails', async () => {
    installRecognitionMock({ onDevice: { availableThrows: true } })

    await expect(checkOnDeviceAvailability('en-US')).resolves.toBe('unavailable')
  })

  it('reports unsupported without an on-device API', async () => {
    installRecognitionMock()

    await expect(checkOnDeviceAvailability('en-US')).resolves.toBe('unsupported')
  })
})

describe('installOnDeviceLanguage', () => {
  it('installs a language pack for the requested language', async () => {
    const mock = installRecognitionMock({
      onDevice: { availability: 'downloadable', installResult: true },
    })

    await expect(installOnDeviceLanguage('ta-IN')).resolves.toBe(true)
    expect(mock.onDevice?.installCalls).toEqual(['ta-IN'])
    expect(mock.installMock).toHaveBeenCalledWith({ langs: ['ta-IN'], processLocally: true })
  })

  it('reports a refused or failed install without throwing', async () => {
    installRecognitionMock({
      onDevice: { availability: 'downloadable', installResult: false },
    })

    await expect(installOnDeviceLanguage('ta-IN')).resolves.toBe(false)
  })

  it('reports a thrown install error as false', async () => {
    installRecognitionMock({
      onDevice: { availability: 'downloadable', installThrows: true },
    })

    await expect(installOnDeviceLanguage('ta-IN')).resolves.toBe(false)
  })

  it('does not install when the API is unsupported', async () => {
    installRecognitionMock()

    await expect(installOnDeviceLanguage('ta-IN')).resolves.toBe(false)
  })
})
