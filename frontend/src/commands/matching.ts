/**
 * Locale-aware text matching shared by the command parser and game adapters.
 *
 * Answer matching reuses the games' own `normalizeAnswer` so a spoken answer
 * is compared exactly like a clicked one (case, spacing, Unicode controls).
 * Command phrases are English for Phase 2; answer matching works with whatever
 * script the challenge content uses.
 */
import { normalizeAnswer } from '../components/games/engine'

/** Normalise recognised speech for comparison. */
export function normalizeSpeech(value: string): string {
  return normalizeAnswer(value)
}

/**
 * True when `phrase` appears in `text` on word boundaries, regardless of how
 * many words it has. Used for option/sentence labels and ordinal words inside a
 * longer phrase; command detection uses the stricter `containsPhrase` below so
 * an answer containing “go” is not treated as a start command.
 */
export function containsWord(text: string, phrase: string): boolean {
  const cleanText = normalizeSpeech(text)
  const cleanPhrase = normalizeSpeech(phrase)
  if (!cleanText || !cleanPhrase) return false
  return ` ${cleanText} `.includes(` ${cleanPhrase} `)
}

/**
 * True when `phrase` appears in `text` on word boundaries. Single-word phrases
 * must match the whole utterance, so an answer such as “go home” is not
 * mistaken for the “go” start command.
 */
export function containsPhrase(text: string, phrase: string): boolean {
  const cleanText = normalizeSpeech(text)
  const cleanPhrase = normalizeSpeech(phrase)
  if (!cleanText || !cleanPhrase) return false
  if (!cleanPhrase.includes(' ')) return cleanText === cleanPhrase
  return containsWord(cleanText, cleanPhrase)
}

/**
 * True when any of `phrases` appears in the utterance. Used for multi-word
 * phrases such as “start the game”, where surrounding words are harmless.
 */
export function containsAnyPhrase(text: string, phrases: readonly string[]): boolean {
  return phrases.some((phrase) => containsPhrase(text, phrase))
}

/** Ordinal words understood in short commands and option selection. */
const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
}

export function parseOrdinalIndex(text: string): number | null {
  const normalized = normalizeSpeech(text)
  for (const [word, index] of Object.entries(ORDINAL_WORDS)) {
    if (containsWord(normalized, word)) return index
  }
  return null
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
}

const TENS_WORDS = new Set(['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'])

/** Zero-code points for common decimal digit scripts; used only for matching. */
const DIGIT_ZEROES = [
  0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6,
  0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x17e0, 0x1810, 0xff10,
]

/** Convert native decimal digits to ASCII so numeric labels still match. */
export function toAsciiDigits(value: string): string {
  return Array.from(value)
    .map((char) => {
      const code = char.codePointAt(0)
      if (code === undefined || code < 0x80) return char
      for (const zero of DIGIT_ZEROES) {
        if (code >= zero && code <= zero + 9) return String(code - zero)
      }
      return char
    })
    .join('')
}

/**
 * Read a small spoken number from an utterance: digits first, then English
 * number words (including “twenty one”). Returns null when none is present.
 * Native-script digits are supported; number words other than English are not
 * yet translated, so the answer label itself remains the reliable fallback.
 */
export function parseSpokenNumber(text: string): number | null {
  const normalized = toAsciiDigits(normalizeSpeech(text))
  const digits = normalized.match(/\b\d{1,4}\b/)
  if (digits) return Number(digits[0])

  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean)
  for (let index = 0; index < tokens.length; index += 1) {
    const base = NUMBER_WORDS[tokens[index]]
    if (base === undefined) continue
    const next = NUMBER_WORDS[tokens[index + 1]]
    if (TENS_WORDS.has(tokens[index]) && next !== undefined && next > 0 && next < 10) {
      return base + next
    }
    return base
  }
  return null
}

/** Index (0-based) of an option chosen by label, ordinal or explicit position. */
export function findOptionIndex(
  transcript: string,
  options: readonly string[],
  explicitIndex?: number,
): number {
  if (explicitIndex !== undefined && explicitIndex >= 1 && explicitIndex <= options.length) {
    return explicitIndex - 1
  }

  const normalized = normalizeSpeech(transcript)
  const ordinal = parseOrdinalIndex(transcript)
  if (ordinal !== null && ordinal >= 1 && ordinal <= options.length) return ordinal - 1

  const exact = options.findIndex((option) => normalizeSpeech(option) === normalized)
  if (exact >= 0) return exact

  // Prefer the longest matching label so “ice cream” beats “ice”.
  let best = -1
  let bestLength = 0
  options.forEach((option, index) => {
    const label = normalizeSpeech(option)
    if (label.length < 2) return
    if (!containsWord(normalized, label)) return
    if (label.length > bestLength) {
      best = index
      bestLength = label.length
    }
  })
  return best
}

/**
 * Every item whose label appears in the utterance. Used by multi-select games
 * where one phrase may contain several answers, e.g. “apple and pear”.
 */
export function findLabelIndexes(transcript: string, labels: readonly string[]): number[] {
  const normalized = normalizeSpeech(transcript)
  if (!normalized) return []
  const matches: number[] = []
  labels.forEach((label, index) => {
    const clean = normalizeSpeech(label)
    if (!clean) return
    if (clean === normalized || (clean.length >= 2 && containsWord(normalized, clean))) {
      matches.push(index)
    }
  })
  return matches
}
