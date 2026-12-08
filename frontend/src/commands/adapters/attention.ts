/** Typed spoken-command adapter for Attention Sort. */
import type { AttentionItem } from '../../lib/api'
import { findLabelIndexes } from '../matching'
import type { GameCommandAdapter } from '../types'
import type { CommandTranslate } from './types'

export interface AttentionCommandDeps {
  items: readonly AttentionItem[]
  selected: readonly string[]
  toggleItem: (id: string) => void
  clearSelection: () => void
  submit: () => void
  t: CommandTranslate
}

const NEGATIVE = /\b(?:remove|unselect|deselect|without|not)\b/

export function createAttentionCommandAdapter(deps: AttentionCommandDeps): GameCommandAdapter {
  return {
    gameId: 'attention-sort',
    handle(command) {
      switch (command.intent) {
        case 'submit':
          deps.submit()
          return { handled: true }

        case 'clear':
          deps.clearSelection()
          return { handled: true, message: deps.t('commands.cleared'), kind: 'info' }

        case 'undo': {
          const last = deps.selected[deps.selected.length - 1]
          if (!last) {
            return { handled: true, message: deps.t('commands.nothingToUndo'), kind: 'info' }
          }
          deps.toggleItem(last)
          return { handled: true, message: deps.t('commands.undo'), kind: 'info' }
        }

        case 'answer': {
          const indexes = findLabelIndexes(
            command.transcript,
            deps.items.map((item) => item.label),
          )
          if (indexes.length === 0) {
            return { handled: true, message: deps.t('commands.noItem'), kind: 'info' }
          }

          const negative = NEGATIVE.test(command.transcript.toLowerCase())
          let changed = 0
          for (const index of indexes) {
            const item = deps.items[index]
            const isSelected = deps.selected.includes(item.id)
            if (negative ? isSelected : !isSelected) {
              deps.toggleItem(item.id)
              changed += 1
            }
          }

          if (changed === 0) {
            return { handled: true, message: deps.t('commands.alreadyChosen'), kind: 'info' }
          }
          return { handled: true }
        }

        default:
          return { handled: false }
      }
    },
  }
}
