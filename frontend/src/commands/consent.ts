/**
 * Consent storage for the optional microphone.
 *
 * Consent is recorded only after the patient confirms the disclosure panel.
 * Listening still has to be started explicitly in each game; this key merely
 * remembers that the disclosure has already been shown on this device.
 */
export const COMMAND_CONSENT_KEY = 'mindful.commands.consent'

export function hasCommandConsent(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(COMMAND_CONSENT_KEY) === 'granted'
  } catch {
    return false
  }
}

export function setCommandConsent(granted: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (granted) window.localStorage.setItem(COMMAND_CONSENT_KEY, 'granted')
    else window.localStorage.removeItem(COMMAND_CONSENT_KEY)
  } catch {
    // Private browsing can reject storage writes; consent still applies now.
  }
}
