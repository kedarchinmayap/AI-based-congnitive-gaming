/**
 * Route a parsed command to the shared game lifecycle or the active game's
 * adapter. This module is pure apart from the callbacks it receives, so the
 * command routing can be unit-tested without React.
 */
import type { FeedbackKind, GameController } from '../components/games/types'
import type { TranslationKey, TranslationValues } from '../i18n'
import type { CommandOutcome, GameCommandAdapter, ParsedCommand } from './types'

export interface CommandEnvironment {
  t: (key: TranslationKey, values?: TranslationValues) => string
  speak: (text: string) => void
  stopListening: () => void
  repeatInstructions: () => void
  repeatFeedback: () => void
}

const GAME_INTENTS = new Set<ParsedCommand['intent']>([
  'answer',
  'submit',
  'undo',
  'clear',
  'move-up',
  'move-down',
])

/** Dispatch one command. Returns whether it was handled. */
export function dispatchCommand(
  command: ParsedCommand,
  controller: GameController,
  adapter: GameCommandAdapter | null | undefined,
  environment: CommandEnvironment,
): CommandOutcome {
  const { t } = environment
  const notify = (message: string, kind: FeedbackKind = 'info') =>
    controller.notify(message, kind)

  switch (command.intent) {
    case 'stop-listening':
      environment.stopListening()
      notify(t('commands.stopped'))
      return { handled: true }

    case 'repeat-instructions':
      environment.repeatInstructions()
      return { handled: true }

    case 'repeat-feedback':
      environment.repeatFeedback()
      return { handled: true }

    case 'pause':
      if (controller.phase === 'playing') {
        controller.pause()
        notify(t('commands.paused'))
      } else if (controller.phase === 'paused') {
        notify(t('commands.alreadyPaused'))
      } else {
        notify(t('commands.notPlaying'))
      }
      return { handled: true }

    case 'resume':
      if (controller.phase === 'paused') {
        controller.resume()
        notify(t('commands.resumed'))
      } else if (controller.phase === 'playing') {
        notify(t('commands.alreadyPlaying'))
      } else {
        notify(t('commands.notPlaying'))
      }
      return { handled: true }

    case 'start':
      if (controller.phase === 'instructions') {
        controller.start()
      } else if (controller.phase === 'results') {
        notify(t('commands.finishedHint'))
      } else {
        notify(t('commands.alreadyStarted'))
      }
      return { handled: true }

    case 'unknown':
      notify(t('commands.notUnderstood'))
      return { handled: false }

    default:
      break
  }

  if (GAME_INTENTS.has(command.intent)) {
    if (controller.phase !== 'playing') {
      notify(t('commands.notPlaying'))
      return { handled: true }
    }
    const outcome = adapter?.handle(command)
    if (outcome?.handled) {
      if (outcome.message) notify(outcome.message, outcome.kind ?? 'info')
      return outcome
    }
    notify(t('commands.notUnderstood'))
    return { handled: false }
  }

  notify(t('commands.notUnderstood'))
  return { handled: false }
}
