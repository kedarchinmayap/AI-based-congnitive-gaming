/** Public surface of the spoken-command layer. */
export { COMMAND_CONSENT_KEY, hasCommandConsent, setCommandConsent } from './consent'
export { LOCALE_BCP47, toRecognitionLanguage } from './languages'
export {
  checkOnDeviceAvailability,
  installOnDeviceLanguage,
  isOnDeviceRecognitionSupported,
  type OnDeviceAvailability,
} from './onDeviceRecognition'
export {
  DEFAULT_RECOGNITION_MODE,
  RECOGNITION_MODE_KEY,
  getRecognitionMode,
  setRecognitionMode,
  type RecognitionMode,
} from './preferences'
export { dispatchCommand, type CommandEnvironment } from './dispatcher'
export { parseCommand } from './parseCommand'
export {
  containsAnyPhrase,
  containsPhrase,
  containsWord,
  findLabelIndexes,
  findOptionIndex,
  normalizeSpeech,
  parseOrdinalIndex,
  parseSpokenNumber,
  toAsciiDigits,
} from './matching'
export {
  getRecognitionConstructor,
  isRecognitionSupported,
  mapRecognitionError,
  type RecognitionFailure,
} from './recognition'
export {
  useOnDeviceRecognition,
  type OnDeviceRecognitionController,
  type OnDeviceStatus,
} from './useOnDeviceRecognition'
export {
  useSpeechRecognition,
  type SpeechRecognitionController,
  type StartRecognitionOptions,
  type UseSpeechRecognitionOptions,
} from './useSpeechRecognition'
export type {
  CommandIntent,
  CommandOutcome,
  GameCommandAdapter,
  ParsedCommand,
} from './types'
export { createAttentionCommandAdapter, type AttentionCommandDeps } from './adapters/attention'
export { createMemoryCommandAdapter, type MemoryCommandDeps } from './adapters/memory'
export { createNumberCommandAdapter, type NumberCommandDeps } from './adapters/number'
export { createPatternCommandAdapter, type PatternCommandDeps } from './adapters/pattern'
export { createStoryCommandAdapter, type StoryCommandDeps } from './adapters/story'
export { createWordCommandAdapter, type WordCommandDeps } from './adapters/word'
