/** Typed spoken-command adapter for Word Recall. */
import type { GameCommandAdapter } from '../types'
import { createChoiceCommandAdapter, type ChoiceCommandDeps } from './choice'

export type WordCommandDeps = ChoiceCommandDeps

export function createWordCommandAdapter(deps: WordCommandDeps): GameCommandAdapter {
  return createChoiceCommandAdapter('word-recall', deps)
}
