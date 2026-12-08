/** Test-only helpers for the optional speech layer (jsdom has no speech API). */
import { vi } from 'vitest'

export interface SpeechMock {
  synth: {
    speak: ReturnType<typeof vi.fn>
    cancel: ReturnType<typeof vi.fn>
    getVoices: () => SpeechSynthesisVoice[]
    addEventListener: ReturnType<typeof vi.fn>
    removeEventListener: ReturnType<typeof vi.fn>
  }
  spoken: SpeechSynthesisUtterance[]
}

/** Build the minimum voice shape the app reads. */
export function voice(lang: string, name = lang): SpeechSynthesisVoice {
  return {
    default: false,
    lang,
    localService: true,
    name,
    voiceURI: name,
  } as SpeechSynthesisVoice
}

class MockUtterance {
  text: string
  lang = ''
  voice: SpeechSynthesisVoice | null = null
  rate = 1
  pitch = 1
  volume = 1
  onstart: ((event: SpeechSynthesisEvent) => void) | null = null
  onend: ((event: SpeechSynthesisEvent) => void) | null = null
  onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null

  constructor(text = '') {
    this.text = text
  }
}

/**
 * Install a synchronous speech synthesis mock. `speak` records the utterance
 * and fires `onstart`; it deliberately does not fire `onend`, so tests can
 * observe the "speaking" state until the provider stops or replaces speech.
 */
export function installSpeechMock(
  voices: SpeechSynthesisVoice[] = [voice('en-US', 'Test English')],
): SpeechMock {
  const spoken: SpeechSynthesisUtterance[] = []
  const synth = {
    speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
      spoken.push(utterance)
      utterance.onstart?.call(utterance, {} as SpeechSynthesisEvent)
    }),
    cancel: vi.fn(),
    getVoices: () => voices,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }

  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance)

  return { synth, spoken }
}
