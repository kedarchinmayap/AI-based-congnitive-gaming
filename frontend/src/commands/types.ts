/**
 * Shared types for the spoken-command layer.
 *
 * Commands are deliberately small, typed intents rather than DOM events. Global
 * intents (start, pause, repeat…) are handled by the game shell; game-specific
 * intents (answer, submit, undo…) are passed to a per-game adapter that calls
 * the same internal handlers the buttons use.
 */
import type { FeedbackKind } from '../components/games/types'

export type CommandIntent =
  | 'start'
  | 'repeat-instructions'
  | 'pause'
  | 'resume'
  | 'repeat-feedback'
  | 'submit'
  | 'answer'
  | 'undo'
  | 'clear'
  | 'move-up'
  | 'move-down'
  | 'stop-listening'
  | 'unknown'

/** A single interpreted utterance. `transcript` is always preserved raw. */
export interface ParsedCommand {
  intent: CommandIntent
  /** Original recognised text, trimmed. Used by adapters for answer matching. */
  transcript: string
  /** Optional 1-based position parsed from phrases such as "move sentence 2 up". */
  index?: number
}

/**
 * Result returned by a game adapter. A handled command may also carry a gentle
 * message; the shell shows/speaks it through the existing feedback channel.
 */
export interface CommandOutcome {
  handled: boolean
  message?: string
  kind?: FeedbackKind
}

/** One typed adapter per game. Implementations live in `./adapters`. */
export interface GameCommandAdapter {
  /** Stable game id, useful for diagnostics and tests. */
  gameId: string
  handle: (command: ParsedCommand) => CommandOutcome
}
