/**
 * Minimal, defensive wrapper around the browser Speech Recognition API.
 *
 * The app never uploads audio itself. Browsers that implement this API may
 * process speech with their own on-device or online service; the consent panel
 * in the game shell discloses that before the microphone is started.
 *
 * Nothing here assumes the API exists: unsupported browsers (and jsdom) get
 * safe `false` / no-op results.
 */

export interface RecognitionAlternative {
  transcript: string
  confidence?: number
}

export interface RecognitionResult {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: RecognitionAlternative
}

export interface RecognitionResultList {
  readonly length: number
  readonly [index: number]: RecognitionResult
}

export interface RecognitionResultEvent {
  resultIndex: number
  results: RecognitionResultList
}

export interface RecognitionErrorEvent {
  error: string
  message?: string
}

/** The subset of the browser interface the app relies on. */
export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  /** Experimental Web Speech API: require processing on this device. */
  processLocally?: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onstart: (() => void) | null
  onresult: ((event: RecognitionResultEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
}

/** Options used by the experimental on-device availability/install methods. */
export interface RecognitionAvailabilityOptions {
  langs: string[]
  processLocally?: boolean
  quality?: 'command' | 'dictation'
}

/** Constructor shape, including the optional on-device static methods. */
export interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionLike
  prototype: SpeechRecognitionLike
  available?: (options: RecognitionAvailabilityOptions) => Promise<unknown>
  install?: (options: RecognitionAvailabilityOptions) => Promise<unknown>
}

interface RecognitionWindow {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}

function recognitionWindow(): RecognitionWindow | null {
  if (typeof window === 'undefined') return null
  return window as unknown as RecognitionWindow
}

/** True when the current browser exposes speech recognition. */
export function isRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== null
}

export function getRecognitionConstructor(): SpeechRecognitionConstructor | null {
  const view = recognitionWindow()
  return view?.SpeechRecognition ?? view?.webkitSpeechRecognition ?? null
}

/**
 * User-facing failure categories. `no-speech` and `aborted` are intentionally
 * ignored so a quiet pause or normal timeout can restart without scaring the
 * patient.
 */
export type RecognitionFailure =
  | 'denied' // not-allowed: microphone permission denied
  | 'service-blocked' // service-not-allowed: browser or policy restriction
  | 'audio' // audio-capture: no usable microphone
  | 'language' // language-not-supported: configured language unsupported
  | 'service-unavailable' // service-not-available: recognition service unavailable
  | 'network' // network: browser speech service could not be reached
  | 'unknown'

export interface RecognitionFailureInfo {
  error: RecognitionFailure
  /** Fatal failures stop listening instead of silently restarting. */
  fatal: boolean
}

/**
 * Map the browser's error code to a small, translatable category. Silence and
 * intentional aborts are returned as null so the caller can restart quietly.
 */
export function mapRecognitionError(code: string): RecognitionFailureInfo | null {
  switch (code) {
    case 'not-allowed':
      return { error: 'denied', fatal: true }
    case 'service-not-allowed':
      return { error: 'service-blocked', fatal: true }
    case 'audio-capture':
      return { error: 'audio', fatal: true }
    case 'language-not-supported':
      return { error: 'language', fatal: true }
    case 'service-not-available':
      return { error: 'service-unavailable', fatal: true }
    case 'network':
      return { error: 'network', fatal: true }
    case 'aborted':
    case 'no-speech':
      return null
    default:
      return { error: 'unknown', fatal: true }
  }
}

/**
 * Development-only diagnostic for browser speech failures.
 *
 * Only the browser's error code and its optional vendor message are logged.
 * Transcripts, audio and other patient content are never included, and nothing
 * is sent to the Mindful backend. `import.meta.env.DEV` lets production builds
 * drop this entirely.
 */
export function logRecognitionDiagnostic(
  event: RecognitionErrorEvent,
  dev = import.meta.env.DEV,
): void {
  if (!dev) return
  const code = typeof event.error === 'string' && event.error ? event.error : 'unknown'
  const message =
    typeof event.message === 'string' ? event.message.trim().slice(0, 200) : ''
  console.debug(`[speech-recognition] ${code}${message ? `: ${message}` : ''}`)
}
