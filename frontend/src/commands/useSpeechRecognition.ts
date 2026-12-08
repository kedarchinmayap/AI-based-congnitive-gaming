/**
 * React controller for opt-in microphone listening.
 *
 * Listening is never automatic: the caller must invoke `start` from a user
 * gesture. Silence and normal browser timeouts restart quietly while the
 * patient is still in a game; permission denial and hard errors stop listening
 * and surface a translatable error category.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getRecognitionConstructor,
  isRecognitionSupported,
  logRecognitionDiagnostic,
  mapRecognitionError,
  type RecognitionFailure,
  type RecognitionResultEvent,
  type SpeechRecognitionLike,
} from './recognition'
import { isOnDeviceRecognitionSupported } from './onDeviceRecognition'

export interface UseSpeechRecognitionOptions {
  /** BCP-47 or short language tag, e.g. `en` or `en-GB`. */
  lang: string
  onResult: (transcript: string) => void
  /** Disable restart-on-end in deterministic tests. Defaults to true. */
  autoRestart?: boolean
  /** Ask the browser to keep recognition on this device. */
  processLocally?: boolean
}

export interface StartRecognitionOptions {
  /** Overrides the hook-level preference for this start only. */
  processLocally?: boolean
}

export interface SpeechRecognitionController {
  supported: boolean
  listening: boolean
  error: RecognitionFailure | null
  /** Text recognised but not final yet. */
  interim: string
  /** Most recent final transcript. */
  lastTranscript: string
  start: (options?: StartRecognitionOptions) => void
  stop: () => void
  clearError: () => void
}

const RESTART_DELAY_MS = 350

export function useSpeechRecognition({
  lang,
  onResult,
  autoRestart = true,
  processLocally = false,
}: UseSpeechRecognitionOptions): SpeechRecognitionController {
  const [supported] = useState(() => isRecognitionSupported())
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<RecognitionFailure | null>(null)
  const [interim, setInterim] = useState('')
  const [lastTranscript, setLastTranscript] = useState('')

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const shouldListenRef = useRef(false)
  const fatalRef = useRef(false)
  const mountedRef = useRef(true)
  const langRef = useRef(lang)
  const onResultRef = useRef(onResult)
  const autoRestartRef = useRef(autoRestart)
  const processLocallyRef = useRef(processLocally)
  const restartTimerRef = useRef<number | null>(null)

  useEffect(() => {
    langRef.current = lang
    const recognition = recognitionRef.current
    if (recognition && shouldListenRef.current) recognition.lang = lang
  }, [lang])

  useEffect(() => {
    onResultRef.current = onResult
  }, [onResult])

  useEffect(() => {
    autoRestartRef.current = autoRestart
  }, [autoRestart])

  useEffect(() => {
    processLocallyRef.current = processLocally
  }, [processLocally])

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    shouldListenRef.current = false
    fatalRef.current = false
    clearRestartTimer()
    if (mountedRef.current) {
      setListening(false)
      setInterim('')
    }
    const recognition = recognitionRef.current
    if (!recognition) return
    try {
      recognition.stop()
    } catch {
      try {
        recognition.abort()
      } catch {
        // Some embedded browsers throw if recognition never started.
      }
    }
  }, [clearRestartTimer])

  const start = useCallback((options?: StartRecognitionOptions) => {
    const Constructor = getRecognitionConstructor()
    if (!Constructor) return
    if (shouldListenRef.current) return

    const local = options?.processLocally ?? processLocallyRef.current
    // Never let an offline request quietly become an online one. The caller
    // should check availability first and show a clear explanation.
    if (local && !isOnDeviceRecognitionSupported(Constructor)) {
      if (mountedRef.current) setError('service-unavailable')
      return
    }

    clearRestartTimer()
    fatalRef.current = false
    shouldListenRef.current = true
    setError(null)

    const recognition = recognitionRef.current ?? new Constructor()
    recognitionRef.current = recognition
    // The browser exposes recognition as a mutable object; these fields can
    // only be configured by assignment.
    // oxlint-disable-next-line react/immutability
    recognition.lang = langRef.current
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    if (local || 'processLocally' in recognition) {
      // oxlint-disable-next-line react/immutability
      recognition.processLocally = local
    }

    recognition.onstart = () => {
      if (mountedRef.current && shouldListenRef.current) setListening(true)
    }

    recognition.onresult = (event: RecognitionResultEvent) => {
      if (!mountedRef.current) return
      const results = event.results
      for (let index = event.resultIndex; index < results.length; index += 1) {
        const result = results[index]
        const transcript = result?.[0]?.transcript?.trim() ?? ''
        if (!transcript) continue
        if (result.isFinal) {
          setLastTranscript(transcript)
          setInterim('')
          onResultRef.current(transcript)
        } else {
          setInterim(transcript)
        }
      }
    }

    recognition.onerror = (event) => {
      // Development-only: browser error code and vendor message, never audio
      // or transcripts. This does not affect the recognition lifecycle.
      logRecognitionDiagnostic(event)
      const failure = mapRecognitionError(event.error)
      if (!failure) return
      fatalRef.current = failure.fatal
      if (mountedRef.current) {
        setError(failure.error)
        if (failure.fatal) {
          setListening(false)
          setInterim('')
        }
      }
      if (failure.fatal) {
        shouldListenRef.current = false
        clearRestartTimer()
      }
    }

    recognition.onend = () => {
      if (!mountedRef.current) return
      setListening(false)
      if (!shouldListenRef.current || fatalRef.current || !autoRestartRef.current) return
      clearRestartTimer()
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null
        if (!shouldListenRef.current || !mountedRef.current) return
        try {
          recognition.start()
          setListening(true)
        } catch {
          // A failed restart will fire `onerror` (often permission denial).
        }
      }, RESTART_DELAY_MS)
    }

    try {
      recognition.start()
      setListening(true)
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : ''
      if (name === 'InvalidStateError') {
        setListening(true)
        return
      }
      shouldListenRef.current = false
      setListening(false)
      setError('unknown')
    }
  }, [clearRestartTimer])

  const clearError = useCallback(() => {
    fatalRef.current = false
    setError(null)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      shouldListenRef.current = false
      clearRestartTimer()
      const recognition = recognitionRef.current
      if (!recognition) return
      try {
        recognition.abort()
      } catch {
        // Ignore browsers that reject abort after a natural stop.
      }
    }
  }, [clearRestartTimer])

  return { supported, listening, error, interim, lastTranscript, start, stop, clearError }
}
