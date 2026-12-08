import { useState } from 'react'
import { createPatternCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { PatternContent } from '../../lib/api'
import { difficultyFromRecommendation, evaluatePatternAnswer } from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface PatternViewProps {
  game: Game
  controller: GameController
}

function PatternPuzzleView({ game, controller }: PatternViewProps) {
  const { t } = useI18n()
  const [chosen, setChosen] = useState<string | null>(null)
  const content = controller.challenge?.content as PatternContent | undefined

  const handleChoice = (option: string) => {
    if (controller.phase !== 'playing' || !content) return
    setChosen(option)
    const correct = evaluatePatternAnswer(content, option)
    controller.recordAttempt(correct)
    if (correct) {
      controller.notify(content.explanation, 'correct')
      controller.finish()
    } else {
      controller.notify(t('pattern.wrong'), 'incorrect')
    }
  }

  const showHint = () => {
    if (!content) return
    controller.useHint()
    controller.notify(t('pattern.hint', { sequence: content.sequence.join('  ') }), 'hint')
  }

  const commandAdapter = createPatternCommandAdapter({
    options: content?.options ?? [],
    chosen,
    choose: handleChoice,
    clearChoice: () => setChosen(null),
    t,
  })

  return (
    <GameShell
      game={game}
      controller={controller}
      spokenInstructions={t('pattern.instructions')}
      commandAdapter={commandAdapter}
      extraInstructions={
        <p className="mt-3 text-lg leading-relaxed text-slate-700">{t('pattern.instructions')}</p>
      }
      onEarlyFinish={() => controller.finish({ completed: false })}
    >
      {content && (
        <div>
          <p className="mb-3 text-lg font-semibold text-slate-700">{t('pattern.label')}</p>
          <div className="flex flex-wrap gap-3" aria-label={t('pattern.sequenceAria')}>
            {content.sequence.map((item, index) => (
              <span
                key={`${item}-${index}`}
                className="flex min-h-16 min-w-16 items-center justify-center rounded-xl border-2 border-sky-200 bg-sky-50 px-4 text-2xl font-bold text-sky-900"
              >
                {item}
              </span>
            ))}
            <span
              className="flex min-h-16 min-w-16 items-center justify-center rounded-xl border-2 border-dashed border-teal-400 bg-teal-50 px-4 text-2xl font-bold text-teal-800"
              aria-label={t('pattern.unknownAria')}
            >
              ?
            </span>
          </div>

          <p className="mb-3 mt-8 text-lg font-semibold text-slate-700">{t('pattern.question')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {content.options.map((option, index) => (
              <button
                key={`${option}-${index}`}
                type="button"
                data-testid={`pattern-option-${index}`}
                aria-pressed={chosen === option}
                onClick={() => handleChoice(option)}
                className={`${optionClassName} ${
                  chosen === option ? 'border-teal-600 bg-teal-50 text-teal-900' : ''
                }`}
              >
                {option}
              </button>
            ))}
          </div>
          <div className="mt-6">
            <HintButton onClick={showHint} />
          </div>
        </div>
      )}
    </GameShell>
  )
}

export function PatternPuzzleGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'medium'),
    language,
    recommendedDifficulty,
  })

  return <PatternPuzzleView key={controller.contentVersion} game={game} controller={controller} />
}
