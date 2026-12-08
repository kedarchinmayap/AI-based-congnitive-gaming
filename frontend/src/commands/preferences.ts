/**
 * Recognition preference storage.
 *
 * The default stays `online` so existing patients keep the browser service
 * behaviour they already consented to. Choosing `offline` is always explicit
 * and never causes an automatic fallback in the other direction.
 */
export type RecognitionMode = 'offline' | 'online'

export const RECOGNITION_MODE_KEY = 'mindful.commands.recognitionMode'

export const DEFAULT_RECOGNITION_MODE: RecognitionMode = 'online'

export function getRecognitionMode(): RecognitionMode {
  if (typeof window === 'undefined') return DEFAULT_RECOGNITION_MODE
  try {
    return window.localStorage.getItem(RECOGNITION_MODE_KEY) === 'offline' ? 'offline' : 'online'
  } catch {
    return DEFAULT_RECOGNITION_MODE
  }
}

export function setRecognitionMode(mode: RecognitionMode): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(RECOGNITION_MODE_KEY, mode)
  } catch {
    // Private browsing can reject storage writes; the choice still applies now.
  }
}
