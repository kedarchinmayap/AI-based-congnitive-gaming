/**
 * Defensive helpers for the experimental on-device Web Speech API.
 *
 * The static `available()` / `install()` methods and the `processLocally`
 * attribute are not present in every browser, so every call is feature
 * detected. The functions report `unsupported` rather than pretending that a
 * language pack exists.
 */
import {
  getRecognitionConstructor,
  type RecognitionAvailabilityOptions,
  type SpeechRecognitionConstructor,
} from './recognition'

export type OnDeviceAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported'

const AVAILABILITY_VALUES = new Set<string>([
  'available',
  'downloadable',
  'downloading',
  'unavailable',
])

/**
 * True only when the constructor exposes both static methods and the
 * `processLocally` attribute. This is a hard requirement: without it a browser
 * could quietly process speech online instead.
 */
export function isOnDeviceRecognitionSupported(
  Constructor: SpeechRecognitionConstructor | null = getRecognitionConstructor(),
): boolean {
  if (!Constructor) return false
  if (typeof Constructor.available !== 'function') return false
  if (typeof Constructor.install !== 'function') return false
  const prototype: unknown = Constructor.prototype
  return (
    typeof prototype === 'object' &&
    prototype !== null &&
    'processLocally' in prototype
  )
}

function optionsFor(lang: string): RecognitionAvailabilityOptions {
  // `processLocally` is required by Chromium's install() even though older
  // documentation listed only `langs`.
  return { langs: [lang], processLocally: true }
}

/** Ask the browser whether on-device recognition is ready for one language. */
export async function checkOnDeviceAvailability(
  lang: string,
  Constructor: SpeechRecognitionConstructor | null = getRecognitionConstructor(),
): Promise<OnDeviceAvailability> {
  if (!Constructor || !isOnDeviceRecognitionSupported(Constructor)) return 'unsupported'
  const available = Constructor.available
  if (!available) return 'unsupported'
  try {
    const result = await available.call(Constructor, optionsFor(lang))
    return typeof result === 'string' && AVAILABILITY_VALUES.has(result)
      ? (result as Exclude<OnDeviceAvailability, 'unsupported'>)
      : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/**
 * Ask the browser to download/install a language pack. Must be called from a
 * user gesture where required by the browser. Returns false for unsupported,
 * refused or failed installs instead of throwing into the UI.
 */
export async function installOnDeviceLanguage(
  lang: string,
  Constructor: SpeechRecognitionConstructor | null = getRecognitionConstructor(),
): Promise<boolean> {
  if (!Constructor || !isOnDeviceRecognitionSupported(Constructor)) return false
  const install = Constructor.install
  if (!install) return false
  try {
    return (await install.call(Constructor, optionsFor(lang))) === true
  } catch {
    return false
  }
}
