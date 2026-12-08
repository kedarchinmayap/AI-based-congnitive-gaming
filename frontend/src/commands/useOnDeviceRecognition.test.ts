import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installRecognitionMock } from './testUtils'
import { useOnDeviceRecognition } from './useOnDeviceRecognition'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('useOnDeviceRecognition', () => {
  it('reports unsupported when the browser has no on-device API', async () => {
    installRecognitionMock()
    const { result } = renderHook(() => useOnDeviceRecognition('en-US'))

    expect(result.current.supported).toBe(false)
    expect(result.current.status).toBe('unsupported')

    let status = ''
    await act(async () => {
      status = await result.current.refresh()
    })
    expect(status).toBe('unsupported')
  })

  it('checks availability for the current language on mount', async () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result } = renderHook(() => useOnDeviceRecognition('hi-IN'))

    await waitFor(() => expect(result.current.status).toBe('available'))
    expect(mock.onDevice?.availableCalls).toContain('hi-IN')
  })

  it('rechecks availability when the language changes', async () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result, rerender } = renderHook(({ lang }) => useOnDeviceRecognition(lang), {
      initialProps: { lang: 'en-US' },
    })
    await waitFor(() => expect(result.current.status).toBe('available'))

    if (mock.onDevice) mock.onDevice.availability = 'downloadable'
    rerender({ lang: 'ta-IN' })

    await waitFor(() => expect(result.current.status).toBe('downloadable'))
    expect(mock.onDevice?.availableCalls).toEqual(expect.arrayContaining(['ta-IN']))
  })

  it('does not check availability while offline mode is inactive', async () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'available' } })
    const { result } = renderHook(() => useOnDeviceRecognition('en-US', false))

    await Promise.resolve()
    expect(result.current.status).toBe('checking')
    expect(mock.onDevice?.availableCalls).toEqual([])
  })

  it('installs a language pack and refreshes availability', async () => {
    const mock = installRecognitionMock({ onDevice: { availability: 'downloadable' } })
    const { result } = renderHook(() => useOnDeviceRecognition('ta-IN'))
    await waitFor(() => expect(result.current.status).toBe('downloadable'))

    let installed = false
    await act(async () => {
      installed = await result.current.install()
    })

    expect(installed).toBe(true)
    expect(mock.onDevice?.installCalls).toEqual(['ta-IN'])
    await waitFor(() => expect(result.current.status).toBe('available'))
    expect(result.current.installFailed).toBe(false)
  })

  it('reports a failed language-pack install without changing availability', async () => {
    installRecognitionMock({
      onDevice: { availability: 'downloadable', installResult: false },
    })
    const { result } = renderHook(() => useOnDeviceRecognition('ta-IN'))
    await waitFor(() => expect(result.current.status).toBe('downloadable'))

    let installed = true
    await act(async () => {
      installed = await result.current.install()
    })

    expect(installed).toBe(false)
    expect(result.current.installFailed).toBe(true)
    expect(result.current.status).toBe('downloadable')
  })

  it('reports a thrown install error as a failure', async () => {
    installRecognitionMock({
      onDevice: { availability: 'downloadable', installThrows: true },
    })
    const { result } = renderHook(() => useOnDeviceRecognition('ta-IN'))
    await waitFor(() => expect(result.current.status).toBe('downloadable'))

    await act(async () => {
      await result.current.install()
    })

    expect(result.current.installFailed).toBe(true)
    expect(result.current.status).toBe('downloadable')
  })
})
