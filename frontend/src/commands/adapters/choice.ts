/**
 * Shared behaviour for single-choice games (Pattern Puzzle and Word Recall).
 * The game-specific adapters below only supply the id and the handlers; the
 * spoken-answer logic stays in one typed place.
 */
import { findOptionIndex } from '../matching'
import type { GameCommandAdapter, ParsedCommand } from '../types'
import type { CommandTranslate } from './types'

export interface ChoiceCommandDeps {
  options: readonly string[]
  chosen: string | null
  choose: (option: string) => void
  clearChoice: () => void
  t: CommandTranslate
}

export function createChoiceCommandAdapter(
  gameId: string,
  deps: ChoiceCommandDeps,
): GameCommandAdapter {
  return {
    gameId,
    handle(command: ParsedCommand) {
      switch (command.intent) {
        case 'answer': {
          const index = findOptionIndex(command.transcript, deps.options, command.index)
          if (index < 0) {
            return { handled: true, message: deps.t('commands.noAnswer'), kind: 'info' }
          }
          deps.choose(deps.options[index])
          return { handled: true }
        }

        case 'submit':
          return {
            handled: true,
            message:
              deps.chosen === null
                ? deps.t('commands.chooseAnswer')
                : deps.t('commands.alreadyChecked'),
            kind: 'info',
          }

        case 'clear':
        case 'undo':
          if (deps.chosen === null) {
            return { handled: true, message: deps.t('commands.chooseAnswer'), kind: 'info' }
          }
          deps.clearChoice()
          return { handled: true, message: deps.t('commands.tryAnother'), kind: 'info' }

        default:
          return { handled: false }
      }
    },
  }
}
