/**
 * Global opt-in voice guidance. Speech is off by default and stays off until
 * the patient enables it in Settings or from the game shell.
 *
 * The provider is intentionally small: it owns the preference, tracks the
 * browser voice list, and turns text into speech. Game logic stays untouched.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { VoiceContext, type VoiceContextValue } from './VoiceContext'
import {
  cancelSpeech,
  findVoiceForLocale,
  isSpeechSupported,
  listVoices,
  speakText,
  subscribeToVoices,
  type VoiceSpeakOptions,
} from './speech'

export const VOICE_PREFERENCE_KEY = 'mindful.voice.enabled'

function readStoredPreference(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(VOICE_PREFERENCE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeStoredPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VOICE_PREFERENCE_KEY, String(enabled))
  } catch {
    // Private browsing can reject storage writes; the session still works.
  }
}

interface VoiceProviderProps {
  children: ReactNode
}

export function VoiceProvider({ children }: VoiceProviderProps) {
  const { code } = useI18n()
  const [supported] = useState(() => isSpeechSupported())
  const [storedEnabled, setStoredEnabled] = useState(readStoredPreference)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listVoices())
  const [speaking, setSpeaking] = useState(false)
  const tokenRef = useRef(0)

  const enabled = supported && storedEnabled

  useEffect(() => {
    if (!supported) return
    const updateVoices = () => setVoices(listVoices())
    updateVoices()
    return subscribeToVoices(updateVoices)
  }, [supported])

  const stop = useCallback(() => {
    tokenRef.current += 1
    setSpeaking(false)
    cancelSpeech()
  }, [])

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!supported) return
      const value = Boolean(next)
      setStoredEnabled(value)
      writeStoredPreference(value)
      if (!value) {
        tokenRef.current += 1
        setSpeaking(false)
        cancelSpeech()
      }
    },
    [supported],
  )

  const speak = useCallback(
    (text: string, options: VoiceSpeakOptions = {}) => {
      if (!enabled || !text.trim()) return

      const token = ++tokenRef.current
      const started = speakText(text, {
        lang: code,
        voice: findVoiceForLocale(code, voices),
        ...options,
        onStart: () => {
          if (tokenRef.current === token) setSpeaking(true)
        },
        onEnd: () => {
          if (tokenRef.current === token) setSpeaking(false)
        },
      })
      if (!started && tokenRef.current === token) setSpeaking(false)
    },
    [code, enabled, voices],
  )

  // Stop speaking when the provider unmounts (for example on sign-out).
  useEffect(
    () => () => {
      tokenRef.current += 1
      cancelSpeech()
    },
    [],
  )

  const value = useMemo<VoiceContextValue>(
    () => ({ supported, enabled, speaking, setEnabled, speak, stop }),
    [supported, enabled, speaking, setEnabled, speak, stop],
  )

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>
}
