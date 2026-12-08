/** Public surface of the optional voice-guidance layer. */
export { VoiceProvider, VOICE_PREFERENCE_KEY } from './VoiceProvider'
export { VoiceContext, defaultVoiceValue, type VoiceContextValue } from './VoiceContext'
export { useVoice } from './useVoice'
export {
  MAX_SPEECH_CHUNK_LENGTH,
  cancelSpeech,
  findVoiceForLocale,
  isSpeechSupported,
  listVoices,
  speakText,
  splitIntoSpeechChunks,
  subscribeToVoices,
  type SpeakTextOptions,
  type VoiceSpeakOptions,
} from './speech'
