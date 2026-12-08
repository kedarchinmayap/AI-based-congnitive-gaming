/** Typed spoken-command adapter for Memory Match. */
import type { MemoryCard } from '../../lib/api'
import { containsWord, normalizeSpeech } from '../matching'
import type { GameCommandAdapter } from '../types'
import type { CommandTranslate } from './types'

export interface MemoryCommandDeps {
  /** Cards in the same order they are displayed. */
  cards: readonly MemoryCard[]
  matchedPairs: readonly string[]
  flipped: readonly string[]
  handleCard: (cardId: string) => void
  t: CommandTranslate
}

function isAvailable(card: MemoryCard, deps: MemoryCommandDeps): boolean {
  return !deps.matchedPairs.includes(card.pair_id) && !deps.flipped.includes(card.id)
}

export function createMemoryCommandAdapter(deps: MemoryCommandDeps): GameCommandAdapter {
  return {
    gameId: 'memory-match',
    handle(command) {
      if (command.intent !== 'answer') return { handled: false }

      const text = normalizeSpeech(command.transcript)
      if (!text) return { handled: false }

      const available = deps.cards.filter((card) => isAvailable(card, deps))
      if (available.length === 0) {
        return { handled: true, message: deps.t('commands.noCard'), kind: 'info' }
      }

      if (command.index !== undefined) {
        const card = deps.cards[command.index - 1]
        if (card && isAvailable(card, deps)) {
          deps.handleCard(card.id)
          return { handled: true }
        }
      }

      const exact = available.find((card) => normalizeSpeech(card.label) === text)
      if (exact) {
        deps.handleCard(exact.id)
        return { handled: true }
      }

      // Prefer the longest matching label so “green apple” selects “Apple”.
      const partial = available
        .filter((card) => {
          const label = normalizeSpeech(card.label)
          return label.length >= 2 && containsWord(text, label)
        })
        .sort((left, right) => normalizeSpeech(right.label).length - normalizeSpeech(left.label).length)

      if (partial.length > 0) {
        deps.handleCard(partial[0].id)
        return { handled: true }
      }

      return { handled: true, message: deps.t('commands.noCard'), kind: 'info' }
    },
  }
}
