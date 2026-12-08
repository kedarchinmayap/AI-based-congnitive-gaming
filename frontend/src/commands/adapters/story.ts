/** Typed spoken-command adapter for Story Order. */
import { normalizeSpeech } from '../matching'
import type { GameCommandAdapter } from '../types'
import type { CommandTranslate } from './types'

export interface StoryCommandStep {
  id: string
  text: string
}

export interface StoryCommandDeps {
  /** Steps in the shuffled order shown on screen. */
  displaySteps: readonly StoryCommandStep[]
  /** Steps already placed, in the patient's chosen order. */
  ordered: readonly StoryCommandStep[]
  chooseStep: (step: StoryCommandStep) => void
  moveUp: (index: number) => void
  moveDown: (index: number) => void
  checkOrder: () => void
  removeLast: () => void
  clear: () => void
  t: CommandTranslate
}

export function createStoryCommandAdapter(deps: StoryCommandDeps): GameCommandAdapter {
  return {
    gameId: 'story-order',
    handle(command) {
      switch (command.intent) {
        case 'answer': {
          const chosenIds = new Set(deps.ordered.map((step) => step.id))
          const candidates = deps.displaySteps.filter((step) => !chosenIds.has(step.id))
          if (candidates.length === 0) {
            return { handled: true, message: deps.t('commands.alreadyChosen'), kind: 'info' }
          }

          if (command.index !== undefined) {
            const byPosition = deps.displaySteps[command.index - 1]
            if (byPosition && !chosenIds.has(byPosition.id)) {
              deps.chooseStep(byPosition)
              return { handled: true }
            }
          }

          const text = normalizeSpeech(command.transcript)
          const exact = candidates.find((step) => normalizeSpeech(step.text) === text)
          if (exact) {
            deps.chooseStep(exact)
            return { handled: true }
          }

          // A short spoken phrase is enough to identify a sentence.
          const contained = candidates.find((step) => {
            const sentence = normalizeSpeech(step.text)
            return text.length >= 4 && (sentence.includes(text) || text.includes(sentence))
          })
          if (contained) {
            deps.chooseStep(contained)
            return { handled: true }
          }

          return { handled: true, message: deps.t('commands.noStep'), kind: 'info' }
        }

        case 'submit':
          deps.checkOrder()
          return { handled: true }

        case 'move-up': {
          if (deps.ordered.length === 0) {
            return { handled: true, message: deps.t('commands.nothingToMove'), kind: 'info' }
          }
          const position = command.index ?? deps.ordered.length
          if (position < 1 || position > deps.ordered.length) {
            return { handled: true, message: deps.t('commands.nothingToMove'), kind: 'info' }
          }
          deps.moveUp(position - 1)
          return { handled: true }
        }

        case 'move-down': {
          if (deps.ordered.length === 0) {
            return { handled: true, message: deps.t('commands.nothingToMove'), kind: 'info' }
          }
          const position = command.index ?? deps.ordered.length
          if (position < 1 || position > deps.ordered.length) {
            return { handled: true, message: deps.t('commands.nothingToMove'), kind: 'info' }
          }
          deps.moveDown(position - 1)
          return { handled: true }
        }

        case 'undo':
          if (deps.ordered.length === 0) {
            return { handled: true, message: deps.t('commands.nothingToUndo'), kind: 'info' }
          }
          deps.removeLast()
          return { handled: true, message: deps.t('commands.undo'), kind: 'info' }

        case 'clear':
          deps.clear()
          return { handled: true, message: deps.t('commands.cleared'), kind: 'info' }

        default:
          return { handled: false }
      }
    },
  }
}
