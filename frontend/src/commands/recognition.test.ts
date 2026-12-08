import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  logRecognitionDiagnostic,
  mapRecognitionError,
  type RecognitionErrorEvent,
} from './recognition'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mapRecognitionError', () => {
  it.each([
    ['not-allowed', 'denied'],
    ['service-not-allowed', 'service-blocked'],
    ['audio-capture', 'audio'],
    ['language-not-supported', 'language'],
    ['service-not-available', 'service-unavailable'],
    ['network', 'network'],
    ['unrecognised-error', 'unknown'],
  ] as const)('maps %s to %s as a fatal failure', (code, expected) => {
    expect(mapRecognitionError(code)).toEqual({ error: expected, fatal: true })
  })

  it.each(['aborted', 'no-speech'])('ignores %s so listening can restart', (code) => {
    expect(mapRecognitionError(code)).toBeNull()
  })
})

describe('logRecognitionDiagnostic', () => {
  it('logs only the browser code and vendor message in development', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    const event = {
      error: 'network',
      message: 'service unreachable',
      transcript: 'a private spoken answer',
    } as RecognitionErrorEvent & { transcript: string }

    logRecognitionDiagnostic(event, true)

    expect(debug).toHaveBeenCalledTimes(1)
    const logged = String(debug.mock.calls[0]?.[0] ?? '')
    expect(logged).toContain('network')
    expect(logged).toContain('service unreachable')
    expect(logged).not.toContain('a private spoken answer')
  })

  it('does not log outside development', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})

    logRecognitionDiagnostic({ error: 'network' }, false)

    expect(debug).not.toHaveBeenCalled()
  })
})
