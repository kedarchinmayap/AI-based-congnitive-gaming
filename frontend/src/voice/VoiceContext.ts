/** React context for the optional voice-guidance layer. */
import { createContext } from 'react'
import type { VoiceSpeakOptions } from './speech'

export interface VoiceContextValue {
  /** Browser exposes speech playback. */
  supported: boolean
  /** The patient has explicitly opted in and speech is supported. */
  enabled: boolean
  /** An utterance is currently being spoken. */
  speaking: boolean
  setEnabled: (enabled: boolean) => void
  speak: (text: string, options?: VoiceSpeakOptions) => void
  stop: () => void
}

/** Safe default for components rendered without a provider (including tests). */
export const defaultVoiceValue: VoiceContextValue = {
  supported: false,
  enabled: false,
  speaking: false,
  setEnabled: () => {},
  speak: () => {},
  stop: () => {},
}

export const VoiceContext = createContext<VoiceContextValue>(defaultVoiceValue)
