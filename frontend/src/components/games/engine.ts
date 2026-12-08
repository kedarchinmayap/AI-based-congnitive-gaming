/**
 * Pure helpers shared by the games and their unit tests.
 * No React, network or clock access lives in this module.
 */
import { DEFAULT_LOCALE, resolveLocale, type LocaleCode } from '../../i18n/registry'
import type {
  AttentionContent,
  ChallengeDifficulty,
  GameMetrics,
  GameRecommendations,
  MemoryCard,
  NumberContent,
  PatternContent,
  WordContent,
} from '../../lib/api'

// ---------------------------------------------------------------------------
// Deterministic shuffling
// ---------------------------------------------------------------------------

function hashSeed(seed: number | string): number {
  const text = String(seed)
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/** Return a shuffled copy of `items`; the same seed always yields the same order. */
export function shuffle<T>(items: readonly T[], seed: number | string): T[] {
  const result = [...items]
  const random = seededRandom(hashSeed(seed))
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

// ---------------------------------------------------------------------------
// Answer validation
// ---------------------------------------------------------------------------

/**
 * Matching-only normalization. Display text is never changed: hidden bidi and
 * zero-width controls are removed only for comparisons, and native-script
 * digits are left intact (Number Trail uses each item's `order`, not its label).
 */
const FORMAT_CONTROLS = new Set([
  '\u061c', '\u200b', '\u200c', '\u200d', '\u200e', '\u200f', '\u2060', '\ufeff',
  '\u202a', '\u202b', '\u202c', '\u202d', '\u202e',
  '\u2066', '\u2067', '\u2068', '\u2069',
])

const PUNCTUATION_MAP: Record<string, string> = {
  '\u2018': "'", '\u2019': "'", '\u201a': "'", '\u201b': "'",
  '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u201f': '"',
  '\u2013': '-', '\u2014': '-', '\u2015': '-', '\u2026': '...',
  '\u00a0': ' ', '\u2007': ' ', '\u202f': ' ', '\u3000': ' ',
}

/** A small locale-insensitive stand-in for Unicode case folding. */
function casefold(value: string): string {
  return value
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ς/g, 'σ')
}

/** Unicode-aware key used by every answer comparison. */
export function normalizeAnswer(value: string): string {
  const cleaned = value
    .normalize('NFC')
    .split('')
    .filter((char) => !FORMAT_CONTROLS.has(char))
    .join('')
    .replace(/[\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f\u2013\u2014\u2015\u2026\u00a0\u2007\u202f\u3000]/g, (char) =>
      PUNCTUATION_MAP[char] ?? char,
    )
    .replace(/\s+/u, ' ')
    .trim()
  return casefold(cleaned).normalize('NFC')
}

/**
 * Reviewed equivalents for common variants where the meaning is unambiguous.
 * Synonyms are scoped to a language so an English pair is never accepted by a
 * Spanish challenge. API-supplied `answers_match` values take precedence.
 */
const REVIEWED_EQUIVALENTS: Partial<Record<LocaleCode, Record<string, string[]>>> = {
  en: {
    couch: ['sofa'],
    sofa: ['couch'],
    tv: ['television'],
    television: ['tv'],
    automobile: ['car'],
    car: ['automobile'],
  },
  es: {
    coche: ['automóvil', 'auto'],
    automóvil: ['coche', 'auto'],
    auto: ['coche'],
  },
  fr: { voiture: ['auto'], auto: ['voiture'] },
  de: { auto: ['wagen'], wagen: ['auto'] },
  pt: { carro: ['automóvel'], automóvel: ['carro'] },
  hi: { बोतल: ['बॉटल'], बॉटल: ['बोतल'] },
  ur: { بوتل: ['بوٹل'], بوٹل: ['بوتل'] },
}

function equivalentTerms(value: string, code: LocaleCode): Set<string> {
  const normalized = normalizeAnswer(value)
  const terms = new Set<string>([normalized])
  const equivalents = REVIEWED_EQUIVALENTS[code]
  if (!equivalents) return terms
  for (const [source, alternatives] of Object.entries(equivalents)) {
    if (normalized === normalizeAnswer(source)) {
      for (const alternative of alternatives) terms.add(normalizeAnswer(alternative))
    }
  }
  return terms
}

/** Compare answers with Unicode normalization and careful, language-scoped synonyms. */
export function answersMatch(
  candidate: string,
  expected: string,
  language: LocaleCode | string = DEFAULT_LOCALE,
): boolean {
  const code = resolveLocale(language)
  const left = equivalentTerms(candidate, code)
  const right = equivalentTerms(expected, code)
  for (const term of left) if (right.has(term)) return true
  return false
}

function resolveCard(card: MemoryCard | string, cards: readonly MemoryCard[]): MemoryCard | undefined {
  const id = typeof card === 'string' ? card : card.id
  return cards.find((candidate) => candidate.id === id)
}

/** True when exactly two selected cards belong to the same pair. */
export function checkMemoryMatch(
  selected: readonly (MemoryCard | string)[],
  cards: readonly MemoryCard[],
): boolean {
  if (selected.length !== 2) return false
  const first = resolveCard(selected[0], cards)
  const second = resolveCard(selected[1], cards)
  if (!first || !second || first.id === second.id) return false
  return first.pair_id === second.pair_id
}

/** Compare a chosen option with the pattern's answer, ignoring case and spacing. */
export function evaluatePatternAnswer(challenge: PatternContent, chosen: string): boolean {
  return normalizeAnswer(chosen) === normalizeAnswer(challenge.answer)
}

export interface AttentionEvaluation {
  correct: number
  incorrect: number
  missed: number
  isCorrect: boolean
}

/** Score a patient's selection for an attention-sort challenge. */
export function evaluateAttentionSelection(
  challenge: AttentionContent,
  selectedIds: readonly string[],
): AttentionEvaluation {
  const selected = new Set(selectedIds)
  const targets = challenge.items.filter((item) => item.is_target)
  const correct = targets.filter((item) => selected.has(item.id)).length
  const incorrect = challenge.items.filter((item) => !item.is_target && selected.has(item.id)).length
  const missed = targets.filter((item) => !selected.has(item.id)).length
  return { correct, incorrect, missed, isCorrect: incorrect === 0 && missed === 0 }
}

/** Compare a chosen word with the word-association answer. */
export function evaluateWordAnswer(
  challenge: WordContent,
  chosen: string,
  language: LocaleCode | string = DEFAULT_LOCALE,
): boolean {
  const supplied = challenge.answers_match ?? []
  if (supplied.some((value) => answersMatch(chosen, value, language))) return true
  return answersMatch(chosen, challenge.answer, language)
}

export interface OrderEvaluation {
  /** True when every item has been placed, in the right order. */
  complete: boolean
  /** Number of correctly placed items at the start of the sequence. */
  correct: number
  /** Id (or step text) expected in the next position, or null when complete. */
  nextExpected: string | null
}

function evaluateSequence(
  expected: readonly string[],
  given: readonly string[],
): OrderEvaluation {
  let correct = 0
  while (
    correct < given.length &&
    correct < expected.length &&
    normalizeAnswer(given[correct]) === normalizeAnswer(expected[correct])
  ) {
    correct += 1
  }
  const complete = given.length === expected.length && correct === expected.length
  return {
    complete,
    correct,
    nextExpected: complete ? null : expected[given.length] ?? null,
  }
}

/** Score the numbers clicked so far against the challenge's ascending order. */
export function evaluateNumberOrder(
  challenge: NumberContent,
  orderedIds: readonly string[],
): OrderEvaluation {
  const expected = [...challenge.items]
    .sort((left, right) => left.order - right.order)
    .map((item) => item.id)
  return evaluateSequence(expected, orderedIds)
}

/** Score the steps chosen so far against the story's original order. */
export function evaluateStoryOrder(
  steps: readonly string[],
  orderedSteps: readonly string[],
): OrderEvaluation {
  return evaluateSequence(steps, orderedSteps)
}

// ---------------------------------------------------------------------------
// Scoring and difficulty
// ---------------------------------------------------------------------------

/** Comfortable completion times used by the backend time bonus. */
export const GAME_TARGET_SECONDS: Record<string, number> = {
  'memory-match': 420,
  'attention-sort': 300,
  'pattern-puzzle': 600,
  'word-recall': 300,
  'number-trail': 480,
  'story-order': 720,
}

const DEFAULT_TARGET_SECONDS = 420

/**
 * Estimate a score for immediate feedback only. The backend remains
 * authoritative: accuracy contributes up to 800, completion adds 200 and a
 * gentle time bonus starts at 50 and loses one point for each 30 seconds over
 * the game's comfortable completion time.
 */
export function calculateLocalScore(
  metrics: GameMetrics,
  durationSeconds = 0,
  gameType = '',
): number {
  const correct = Math.max(0, metrics.correct)
  const incorrect = Math.max(0, metrics.incorrect)
  const accuracy = correct / Math.max(1, correct + incorrect)
  const accuracyScore = Math.round(800 * accuracy)
  const completionBonus = metrics.completed ? 200 : 0
  const target = GAME_TARGET_SECONDS[gameType] ?? DEFAULT_TARGET_SECONDS
  const overtime = Math.max(0, Math.floor(durationSeconds) - target)
  const timeBonus = Math.max(0, 50 - Math.floor(overtime / 30))
  return Math.max(0, Math.min(1000, accuracyScore + completionBonus + timeBonus))
}

function normalizeDifficulty(value: unknown): ChallengeDifficulty | null {
  if (typeof value !== 'string') return null
  switch (normalizeAnswer(value)) {
    case 'easy':
      return 'easy'
    case 'medium':
    case 'moderate':
      return 'medium'
    case 'hard':
    case 'challenging':
      return 'hard'
    default:
      return null
  }
}

/**
 * Read a recommended difficulty, tolerating the catalogue's labels
 * ("Moderate", "Challenging") as well as API values ("medium", "hard").
 * Pass the whole recommendation map plus a game id, or a single value.
 */
export function difficultyFromRecommendation(
  rec: GameRecommendations | string | null | undefined,
  fallback: ChallengeDifficulty,
  gameType?: string,
): ChallengeDifficulty {
  if (typeof rec === 'string') return normalizeDifficulty(rec) ?? normalizeDifficulty(fallback) ?? 'easy'
  if (rec && typeof rec === 'object' && gameType) {
    return normalizeDifficulty(rec[gameType]) ?? normalizeDifficulty(fallback) ?? 'easy'
  }
  return normalizeDifficulty(fallback) ?? 'easy'
}
