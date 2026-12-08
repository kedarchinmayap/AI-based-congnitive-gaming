/** Shared types for the playable games. */
import type {
  ChallengeDifficulty,
  ChallengeResponse,
  GameMetrics,
  SessionResponse,
} from '../../lib/api'
import type { Game } from '../../data/sampleData'

export type Difficulty = ChallengeDifficulty

export type { ChallengeDifficulty, GameMetrics }

export type GamePhase = 'loading' | 'instructions' | 'playing' | 'paused' | 'results' | 'error'

export type FeedbackKind = 'idle' | 'correct' | 'incorrect' | 'hint' | 'info'

export interface Feedback {
  kind: FeedbackKind
  message: string
}

/** Everything a game component needs from the shared session hook. */
export interface GameController {
  phase: GamePhase
  challenge: ChallengeResponse | null
  /** Increments whenever new content loads, used to reset per-game state. */
  contentVersion: number
  session: SessionResponse | null
  elapsedSeconds: number
  paused: boolean
  busy: boolean
  error: string | null
  feedback: Feedback
  score: number | null
  metrics: GameMetrics
  difficulty: Difficulty
  sourceLabel: string | null
  setDifficulty: (difficulty: Difficulty) => void
  start: () => void
  pause: () => void
  resume: () => void
  finish: (overrides?: Partial<GameMetrics>) => void
  quit: () => void
  restart: () => void
  retry: () => void
  notify: (message: string, kind?: FeedbackKind) => void
  recordAttempt: (correct: boolean) => void
  useHint: () => void
}

export interface GameComponentProps {
  game: Game
  language?: string
  /** `null` means recommendations were loaded but none apply (use the fallback). */
  recommendedDifficulty?: Difficulty | null
}

export interface UseGameSessionOptions {
  gameType: string
  gameName: string
  fallbackDifficulty: Difficulty
  language?: string
  recommendedDifficulty?: Difficulty | null
}
