/** Typed spoken-command adapter for Number Trail. */
import type { NumberItem } from '../../lib/api'
import { normalizeSpeech, parseSpokenNumber, toAsciiDigits } from '../matching'
import type { GameCommandAdapter } from '../types'
import type { CommandTranslate } from './types'

export interface NumberCommandDeps {
  items: readonly NumberItem[]
  orderedIds: readonly string[]
  select: (id: string) => void
  undo: () => void
  clear: () => void
  t: CommandTranslate
}

function labelNumber(item: NumberItem): number | null {
  const direct = Number(toAsciiDigits(item.label).trim())
  if (Number.isFinite(direct)) return direct
  return parseSpokenNumber(item.label)
}

export function createNumberCommandAdapter(deps: NumberCommandDeps): GameCommandAdapter {
  return {
    gameId: 'number-trail',
    handle(command) {
      switch (command.intent) {
        case 'answer': {
          const text = normalizeSpeech(command.transcript)
          const spoken = parseSpokenNumber(command.transcript)

          const exact = deps.items.find((item) => normalizeSpeech(item.label) === text)
          const byNumber =
            spoken === null
              ? undefined
              : deps.items.find((item) => labelNumber(item) === spoken)

          const item = exact ?? byNumber
          if (!item) {
            return { handled: true, message: deps.t('commands.noNumber'), kind: 'info' }
          }
          if (deps.orderedIds.includes(item.id)) {
            return { handled: true, message: deps.t('commands.alreadyChosen'), kind: 'info' }
          }
          deps.select(item.id)
          return { handled: true }
        }

        case 'submit':
          return { handled: true, message: deps.t('commands.chooseNextNumber'), kind: 'info' }

        case 'undo':
          deps.undo()
          return { handled: true }

        case 'clear':
          deps.clear()
          return { handled: true, message: deps.t('commands.cleared'), kind: 'info' }

        default:
          return { handled: false }
      }
    },
  }
}
