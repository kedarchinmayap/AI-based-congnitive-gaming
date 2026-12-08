/**
 * Deterministic, dependency-free spoken-command parser.
 *
 * The parser turns a transcript into a typed intent. It never touches the DOM
 * or performs an action: game adapters receive the intent and decide whether
 * it applies. Command phrases are English for Phase 2; answer text is passed
 * through untouched so each game can match it in the challenge's language.
 */
import { containsAnyPhrase, normalizeSpeech, parseOrdinalIndex, parseSpokenNumber } from './matching'
import type { CommandIntent, ParsedCommand } from './types'

interface PhraseRule {
  intent: CommandIntent
  phrases: readonly string[]
}

/**
 * Multi-word phrase rules, checked in order. Single-word phrases only match a
 * whole utterance (see `containsPhrase`), which avoids treating an answer that
 * contains “go” or “play” as a command.
 */
const PHRASE_RULES: readonly PhraseRule[] = [
  {
    intent: 'stop-listening',
    phrases: [
      'stop listening',
      'stop the microphone',
      'turn off the microphone',
      'microphone off',
      'listen no more',
    ],
  },
  {
    intent: 'repeat-instructions',
    phrases: [
      'repeat instructions',
      'repeat the instructions',
      'read instructions',
      'read the instructions',
      'instructions again',
      'say the instructions again',
      'what are the instructions',
      'tell me the instructions',
      'repeat',
    ],
  },
  {
    intent: 'repeat-feedback',
    phrases: [
      'repeat feedback',
      'repeat the feedback',
      'read the feedback',
      'say that again',
      'say it again',
      'what did you say',
      'repeat the message',
      'again',
    ],
  },
  {
    intent: 'pause',
    phrases: ['pause', 'pause the game', 'stop', 'stop for now', 'take a break', 'hold on', 'wait a moment'],
  },
  {
    intent: 'resume',
    phrases: ['resume', 'resume the game', 'continue', 'continue playing', 'carry on', 'unpause'],
  },
  {
    intent: 'undo',
    phrases: ['undo', 'back a step', 'go back', 'back', 'take back', 'remove the last one'],
  },
  {
    intent: 'clear',
    phrases: [
      'start over',
      'start again',
      'restart',
      'reset',
      'clear',
      'clear all',
      'clear everything',
      'clear my answer',
      'clear the answer',
      'remove all',
    ],
  },
  {
    intent: 'submit',
    phrases: [
      'submit',
      'submit answer',
      'submit my answer',
      'check',
      'check my answer',
      'check answer',
      'check my choices',
      'check my order',
      'done',
      'finished',
      'i am done',
      "i'm done",
      'that is my answer',
      "that's my answer",
      'confirm',
    ],
  },
  {
    intent: 'start',
    phrases: [
      'start',
      'start game',
      'start the game',
      'start playing',
      'begin',
      'begin game',
      'begin the game',
      'let us start',
      "let's start",
      'please start',
      'play',
      'play game',
      'play the game',
      'go',
    ],
  },
]

const MOVE_UP = /^(?:please\s+)?(?:(?:move|put|send|take)\b.*\bup\b|go\s+up|up\s+one|up)$/
const MOVE_DOWN = /^(?:please\s+)?(?:(?:move|put|send|take)\b.*\bdown\b|go\s+down|down\s+one|down)$/

const INDEX_NOUNS = 'sentence|step|item|card|number|option|choice|answer|row'

function extractIndex(normalized: string): number | undefined {
  const match = normalized.match(
    new RegExp(`\\b(?:${INDEX_NOUNS})\\s+(\\d{1,2}|[a-z]+)\\b`),
  )
  if (match) {
    const raw = match[1]
    const value = /^\d+$/.test(raw) ? Number(raw) : parseSpokenNumber(raw)
    if (value !== null) return value
  }
  return parseOrdinalIndex(normalized) ?? undefined
}

/** Parse one recognised utterance into a typed command. */
export function parseCommand(transcript: string): ParsedCommand {
  const trimmed = transcript.trim()
  const normalized = normalizeSpeech(trimmed)

  if (!normalized) return { intent: 'unknown', transcript: trimmed }

  const index = extractIndex(normalized)

  if (containsAnyPhrase(normalized, PHRASE_RULES[0].phrases)) {
    return { intent: 'stop-listening', transcript: trimmed, index }
  }

  for (const rule of PHRASE_RULES.slice(1, 3)) {
    if (containsAnyPhrase(normalized, rule.phrases)) {
      return { intent: rule.intent, transcript: trimmed, index }
    }
  }

  if (MOVE_UP.test(normalized)) return { intent: 'move-up', transcript: trimmed, index }
  if (MOVE_DOWN.test(normalized)) return { intent: 'move-down', transcript: trimmed, index }

  for (const rule of PHRASE_RULES.slice(3)) {
    if (containsAnyPhrase(normalized, rule.phrases)) {
      return { intent: rule.intent, transcript: trimmed, index }
    }
  }

  return { intent: 'answer', transcript: trimmed, index }
}
