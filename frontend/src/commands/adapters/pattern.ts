/** Typed spoken-command adapter for Pattern Puzzle. */
import type { GameCommandAdapter } from '../types'
import { createChoiceCommandAdapter, type ChoiceCommandDeps } from './choice'

export type PatternCommandDeps = ChoiceCommandDeps

export function createPatternCommandAdapter(deps: PatternCommandDeps): GameCommandAdapter {
  return createChoiceCommandAdapter('pattern-puzzle', deps)
}
