import { useContext } from 'react'
import { VoiceContext, type VoiceContextValue } from './VoiceContext'

/** Read the optional voice-guidance context. */
export function useVoice(): VoiceContextValue {
  return useContext(VoiceContext)
}
