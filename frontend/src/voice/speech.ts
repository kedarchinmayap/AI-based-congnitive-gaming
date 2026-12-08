/**
 * Thin, defensive wrapper around the browser Speech Synthesis API.
 *
 * The API is optional: unsupported browsers (and jsdom) simply get `false` or
 * empty results, so callers never need to feature-detect on their own. Nothing
 * here touches the network; speech is produced by the browser or operating
 * system voice the user already has.
 */

/** Options shared by the provider and the low-level speech helper. */
export interface VoiceSpeakOptions {
  rate?: number
  pitch?: number
  volume?: number
}

export interface SpeakTextOptions extends VoiceSpeakOptions {
  lang: string
  voice?: SpeechSynthesisVoice | null
  onStart?: () => void
  onEnd?: () => void
}

/** Long instructions are split so browsers do not silently truncate them. */
export const MAX_SPEECH_CHUNK_LENGTH = 180

type UtteranceConstructor = new (text?: string) => SpeechSynthesisUtterance

interface SpeechWindow {
  speechSynthesis?: SpeechSynthesis
  SpeechSynthesisUtterance?: UtteranceConstructor
}

function speechWindow(): SpeechWindow | null {
  if (typeof window === 'undefined') return null
  return window as unknown as SpeechWindow
}

/** True when the current browser exposes speech playback. */
export function isSpeechSupported(): boolean {
  const view = speechWindow()
  return Boolean(view && view.speechSynthesis && view.SpeechSynthesisUtterance)
}

/** Voices currently known to the browser. Often empty until `voiceschanged`. */
export function listVoices(): SpeechSynthesisVoice[] {
  const view = speechWindow()
  if (!view?.speechSynthesis) return []
  try {
    return Array.from(view.speechSynthesis.getVoices())
  } catch {
    return []
  }
}

/**
 * Pick the best available voice for a locale such as `en`, `en-GB` or `pt-BR`.
 * Exact locale matches win, then any voice sharing the base language.
 */
export function findVoiceForLocale(
  locale: string,
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const target = locale.trim().toLowerCase().replace(/_/g, '-')
  if (!target || voices.length === 0) return null

  const normalize = (value: string) => value.trim().toLowerCase().replace(/_/g, '-')
  const exact = voices.find((voice) => normalize(voice.lang) === target)
  if (exact) return exact

  const base = target.split('-')[0]
  return (
    voices.find((voice) => normalize(voice.lang).split('-')[0] === base) ??
    null
  )
}

/**
 * Split text into speakable chunks without cutting words where possible.
 * Punctuation-heavy writing (including CJK full stops) is preferred, with a
 * word-boundary fallback for very long sentences.
 */
export function splitIntoSpeechChunks(
  text: string,
  maxLength: number = MAX_SPEECH_CHUNK_LENGTH,
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return []
  if (normalized.length <= maxLength) return [normalized]

  const sentences = normalized.match(/[^.!?。！？;；:：]+[.!?。！？;；:：]?/g) ?? [normalized]
  const chunks: string[] = []
  let current = ''

  const flush = () => {
    if (current) {
      chunks.push(current)
      current = ''
    }
  }

  for (const part of sentences) {
    const sentence = part.trim()
    if (!sentence) continue
    if (sentence.length > maxLength) {
      flush()
      chunks.push(...splitLongSegment(sentence, maxLength))
      continue
    }
    if (current && `${current} ${sentence}`.length > maxLength) flush()
    current = current ? `${current} ${sentence}` : sentence
  }
  flush()
  return chunks
}

function splitLongSegment(text: string, maxLength: number): string[] {
  const chunks: string[] = []
  let remaining = text
  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength)
    const boundary = window.lastIndexOf(' ')
    const cut = boundary > 0 ? boundary : maxLength
    chunks.push(remaining.slice(0, cut).trim())
    remaining = remaining.slice(cut).trim()
  }
  if (remaining) chunks.push(remaining)
  return chunks.filter(Boolean)
}

/**
 * Speak text with the browser voice. Returns false when speech is unavailable
 * or the text is empty. Any previous utterance is cancelled first.
 */
export function speakText(text: string, options: SpeakTextOptions): boolean {
  const view = speechWindow()
  if (!view?.speechSynthesis || !view.SpeechSynthesisUtterance) return false

  const chunks = splitIntoSpeechChunks(text)
  if (chunks.length === 0) return false

  const synth = view.speechSynthesis
  const Utterance = view.SpeechSynthesisUtterance
  let cancelled = false

  synth.cancel()

  const speakChunk = (index: number) => {
    if (cancelled) return
    const utterance = new Utterance(chunks[index])
    utterance.lang = options.lang
    if (options.voice) utterance.voice = options.voice
    utterance.rate = options.rate ?? 0.9
    utterance.pitch = options.pitch ?? 1
    utterance.volume = options.volume ?? 1
    utterance.onstart = index === 0 ? () => options.onStart?.() : null
    utterance.onend = () => {
      if (cancelled) return
      if (index + 1 < chunks.length) speakChunk(index + 1)
      else options.onEnd?.()
    }
    utterance.onerror = () => {
      if (cancelled) return
      options.onEnd?.()
    }
    synth.speak(utterance)
  }

  speakChunk(0)

  // Returning a cancellation handle keeps the module usable on its own; the
  // provider normally calls `cancelSpeech` instead.
  return true
}

/** Stop any current or queued utterance. Safe when unsupported. */
export function cancelSpeech(): void {
  const view = speechWindow()
  if (!view?.speechSynthesis) return
  try {
    view.speechSynthesis.cancel()
  } catch {
    // Some embedded browsers throw if speech was never initialised.
  }
}

/**
 * Subscribe to the browser's delayed voice list. Returns a cleanup function.
 * Handles implementations that only expose `onvoiceschanged`.
 */
export function subscribeToVoices(listener: () => void): () => void {
  const view = speechWindow()
  const synth = view?.speechSynthesis
  if (!synth) return () => {}

  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', listener)
    return () => synth.removeEventListener('voiceschanged', listener)
  }

  synth.onvoiceschanged = listener
  return () => {
    if (synth.onvoiceschanged === listener) synth.onvoiceschanged = null
  }
}
