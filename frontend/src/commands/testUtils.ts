/**
 * Test-only speech-recognition mock. jsdom has no Speech Recognition API, so
 * tests install this class and drive results/errors explicitly.
 */
import { act } from '@testing-library/react'
import { vi } from 'vitest'
import type { OnDeviceAvailability } from './onDeviceRecognition'
import type {
  RecognitionErrorEvent,
  RecognitionResultEvent,
  SpeechRecognitionLike,
} from './recognition'

export class MockRecognition implements SpeechRecognitionLike {
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  processLocally?: boolean
  onstart: (() => void) | null = null
  onresult: ((event: RecognitionResultEvent) => void) | null = null
  onerror: ((event: RecognitionErrorEvent) => void) | null = null
  onend: (() => void) | null = null

  start = vi.fn(() => {
    this.onstart?.()
  })

  stop = vi.fn(() => {
    this.onend?.()
  })

  abort = vi.fn(() => {
    this.onend?.()
  })
}

export interface OnDeviceMockOptions {
  availability?: Exclude<OnDeviceAvailability, 'unsupported'>
  installResult?: boolean
  availableThrows?: boolean
  installThrows?: boolean
}

export interface OnDeviceMockState {
  availability: Exclude<OnDeviceAvailability, 'unsupported'>
  installResult: boolean
  availableCalls: string[]
  installCalls: string[]
}

export interface RecognitionMock {
  instances: MockRecognition[]
  get instance(): MockRecognition | null
  /** Mutable on-device state when the mock exposes the offline API. */
  onDevice: OnDeviceMockState | null
  availableMock: ReturnType<typeof vi.fn> | null
  installMock: ReturnType<typeof vi.fn> | null
  emitResult(transcript: string, isFinal?: boolean, recognition?: MockRecognition | null): void
  emitError(code: string, recognition?: MockRecognition | null): void
  emitEnd(recognition?: MockRecognition | null): void
}

export function installRecognitionMock(
  options: { onDevice?: OnDeviceMockOptions } = {},
): RecognitionMock {
  const instances: MockRecognition[] = []

  const onDevice: OnDeviceMockState | null = options.onDevice
    ? {
        availability: options.onDevice.availability ?? 'available',
        installResult: options.onDevice.installResult ?? true,
        availableCalls: [],
        installCalls: [],
      }
    : null

  const availableMock = onDevice
    ? vi.fn(async ({ langs }: { langs: string[] }) => {
        onDevice.availableCalls.push(langs[0] ?? '')
        if (options.onDevice?.availableThrows) throw new Error('availability failed')
        return onDevice.availability
      })
    : null

  const installMock = onDevice
    ? vi.fn(async ({ langs }: { langs: string[] }) => {
        onDevice.installCalls.push(langs[0] ?? '')
        if (options.onDevice?.installThrows) throw new Error('installation failed')
        if (onDevice.installResult) onDevice.availability = 'available'
        return onDevice.installResult
      })
    : null

  class InstalledRecognition extends MockRecognition {
    static available = availableMock ?? undefined
    static install = installMock ?? undefined

    constructor() {
      super()
      instances.push(this)
    }
  }

  if (onDevice) {
    // Native browsers expose processLocally on the prototype, which is what
    // the capability detector checks.
    Object.defineProperty(InstalledRecognition.prototype, 'processLocally', {
      configurable: true,
      writable: true,
      value: false,
    })
  }

  vi.stubGlobal('SpeechRecognition', InstalledRecognition)

  const last = () => instances[instances.length - 1] ?? null

  return {
    instances,
    get instance() {
      return last()
    },
    onDevice,
    availableMock,
    installMock,
    emitResult(transcript, isFinal = true, recognition = last()) {
      if (!recognition) throw new Error('Recognition has not been started')
      act(() => {
        recognition.onresult?.({
          resultIndex: 0,
          results: {
            length: 1,
            0: {
              isFinal,
              length: 1,
              0: { transcript, confidence: 1 },
            },
          },
        })
      })
    },
    emitError(code, recognition = last()) {
      if (!recognition) throw new Error('Recognition has not been started')
      act(() => {
        recognition.onerror?.({ error: code })
      })
    },
    emitEnd(recognition = last()) {
      if (!recognition) throw new Error('Recognition has not been started')
      act(() => {
        recognition.onend?.()
      })
    },
  }
}
