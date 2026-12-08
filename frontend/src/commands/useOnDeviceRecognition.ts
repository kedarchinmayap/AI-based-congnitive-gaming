/**
 * React state for on-device availability and language-pack installation.
 *
 * The hook never starts recognition and never downloads a pack by itself:
 * `install` is only called from a user-initiated action.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  checkOnDeviceAvailability,
  installOnDeviceLanguage,
  isOnDeviceRecognitionSupported,
  type OnDeviceAvailability,
} from './onDeviceRecognition'

export type OnDeviceStatus = OnDeviceAvailability | 'checking'

export interface OnDeviceRecognitionController {
  supported: boolean
  status: OnDeviceStatus
  installing: boolean
  installFailed: boolean
  /** Re-check the current language and update `status`. */
  refresh: () => Promise<OnDeviceStatus>
  /** User-initiated language-pack download. Returns whether it succeeded. */
  install: () => Promise<boolean>
}

export function useOnDeviceRecognition(
  lang: string,
  active = true,
): OnDeviceRecognitionController {
  const [supported] = useState(() => isOnDeviceRecognitionSupported())
  const [status, setStatus] = useState<OnDeviceStatus>(() =>
    supported ? 'checking' : 'unsupported',
  )
  const [installing, setInstalling] = useState(false)
  const [installFailed, setInstallFailed] = useState(false)

  const langRef = useRef(lang)
  const mountedRef = useRef(true)
  const requestRef = useRef(0)

  useEffect(() => {
    langRef.current = lang
  }, [lang])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refresh = useCallback(async (): Promise<OnDeviceStatus> => {
    if (!supported) {
      if (mountedRef.current) setStatus('unsupported')
      return 'unsupported'
    }

    const request = requestRef.current + 1
    requestRef.current = request
    if (mountedRef.current) {
      setStatus('checking')
      setInstallFailed(false)
    }

    const next = await checkOnDeviceAvailability(langRef.current)
    if (mountedRef.current && request === requestRef.current) setStatus(next)
    return next
  }, [supported])

  // Check once per selected language while the offline option is active.
  useEffect(() => {
    if (!active) return
    void refresh()
  }, [active, lang, refresh])

  const install = useCallback(async (): Promise<boolean> => {
    if (!supported) {
      if (mountedRef.current) setInstallFailed(true)
      return false
    }

    const targetLang = langRef.current
    if (mountedRef.current) {
      setInstalling(true)
      setInstallFailed(false)
    }

    const installed = await installOnDeviceLanguage(targetLang)
    if (!mountedRef.current) return installed

    setInstalling(false)
    if (!installed) {
      setInstallFailed(true)
      return false
    }

    requestRef.current += 1
    const next = await checkOnDeviceAvailability(targetLang)
    if (mountedRef.current && langRef.current === targetLang) setStatus(next)
    return true
  }, [supported])

  return { supported, status, installing, installFailed, refresh, install }
}
