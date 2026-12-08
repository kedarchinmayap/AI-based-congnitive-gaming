import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installRecognitionMock } from './testUtils'
import { useSpeechRecognition } from './useSpeechRecognition'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderRecognition(
  options: { autoRestart?: boolean; processLocally?: boolean } = {},
) {
  const onResult = vi.fn()
  const hook = renderHook(() =>
    useSpeechRecognition({
      lang: 'en-GB',
      onResult,
      autoRestart: options.autoRestart,
      processLocally: options.processLocally,
    }),
  )
  return { ...hook, onResult }
}

describe('useSpeechRecognition', () => {
  it('reports an unsupported browser without throwing', () => {
    const { result } = renderRecognition()

    expect(result.current.supported).toBe(false)
    expect(() => act(() => result.current.start())).not.toThrow()
    expect(result.current.listening).toBe(false)
  })

  it('starts the recogniser with the current language and options', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    expect(result.current.supported).toBe(true)
    act(() => result.current.start())

    const recognition = mock.instance
    expect(recognition).not.toBeNull()
    expect(recognition?.start).toHaveBeenCalledTimes(1)
    expect(recognition?.lang).toBe('en-GB')
    expect(recognition?.continuous).toBe(true)
    expect(recognition?.interimResults).toBe(true)
    expect(recognition?.maxAlternatives).toBe(1)
    expect(recognition?.processLocally).toBe(false)
    expect(result.current.listening).toBe(true)
  })

  it('ignores a repeated start while already listening', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start())
    act(() => result.current.start())

    expect(mock.instances).toHaveLength(1)
    expect(mock.instance?.start).toHaveBeenCalledTimes(1)
  })

  it('shows interim text and delivers final transcripts', () => {
    const mock = installRecognitionMock()
    const { result, onResult } = renderRecognition()

    act(() => result.current.start())
    mock.emitResult('one', false)

    expect(result.current.interim).toBe('one')
    expect(result.current.lastTranscript).toBe('')
    expect(onResult).not.toHaveBeenCalled()

    mock.emitResult('one', true)

    expect(result.current.interim).toBe('')
    expect(result.current.lastTranscript).toBe('one')
    expect(onResult).toHaveBeenCalledWith('one')
  })

  it('stops listening on request', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start())
    mock.emitResult('one', false)
    act(() => result.current.stop())

    expect(result.current.listening).toBe(false)
    expect(result.current.interim).toBe('')
    expect(mock.instance?.stop).toHaveBeenCalled()
  })

  it('reports permission denial and stops listening', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start())
    mock.emitError('not-allowed')

    expect(result.current.error).toBe('denied')
    expect(result.current.listening).toBe(false)

    act(() => result.current.clearError())
    expect(result.current.error).toBeNull()

    act(() => result.current.start())
    expect(result.current.error).toBeNull()
    expect(result.current.listening).toBe(true)
    expect(mock.instance?.start).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['not-allowed', 'denied'],
    ['service-not-allowed', 'service-blocked'],
    ['audio-capture', 'audio'],
    ['language-not-supported', 'language'],
    ['service-not-available', 'service-unavailable'],
    ['network', 'network'],
    ['unexpected-browser-error', 'unknown'],
  ] as const)(
    'maps the %s error to the %s category and stops listening',
    (code, expected) => {
      const mock = installRecognitionMock()
      const { result } = renderRecognition()

      act(() => result.current.start())
      mock.emitError(code)

      expect(result.current.error).toBe(expected)
      expect(result.current.listening).toBe(false)
    },
  )

  it('ignores silence and intentional aborts', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start())
    mock.emitError('no-speech')
    mock.emitError('aborted')

    expect(result.current.error).toBeNull()
    expect(result.current.listening).toBe(true)
  })

  it('does not restart after ending when autoRestart is disabled', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition({ autoRestart: false })

    act(() => result.current.start())
    mock.emitEnd()

    expect(result.current.listening).toBe(false)
    expect(mock.instance?.start).toHaveBeenCalledTimes(1)
  })

  it('restarts quietly after a normal end when autoRestart is enabled', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start())
    vi.useFakeTimers()
    mock.emitEnd()

    expect(result.current.listening).toBe(false)
    act(() => vi.advanceTimersByTime(350))

    expect(mock.instance?.start).toHaveBeenCalledTimes(2)
    expect(result.current.listening).toBe(true)
  })
})

describe('useSpeechRecognition on-device preference', () => {
  it('starts on-device recognition when requested for one start', () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result } = renderRecognition()

    act(() => result.current.start({ processLocally: true }))

    expect(mock.instance?.start).toHaveBeenCalledTimes(1)
    expect(mock.instance?.processLocally).toBe(true)
    expect(result.current.listening).toBe(true)
  })

  it('uses the hook-level on-device preference by default', () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result } = renderRecognition({ processLocally: true })

    act(() => result.current.start())

    expect(mock.instance?.processLocally).toBe(true)
  })

  it('allows an explicit online start even when the hook prefers on-device', () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result } = renderRecognition({ processLocally: true })

    act(() => result.current.start({ processLocally: false }))

    expect(mock.instance?.processLocally).toBe(false)
    expect(result.current.listening).toBe(true)
  })

  it('refuses an on-device start when the browser has no on-device API', () => {
    const mock = installRecognitionMock()
    const { result } = renderRecognition()

    act(() => result.current.start({ processLocally: true }))

    // No silent online fallback: no recogniser is created at all.
    expect(mock.instances).toHaveLength(0)
    expect(result.current.error).toBe('service-unavailable')
    expect(result.current.listening).toBe(false)
  })
})
