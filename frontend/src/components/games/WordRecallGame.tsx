import { useState } from 'react'
import { createWordCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { WordContent } from '../../lib/api'
import { difficultyFromRecommendation, evaluateWordAnswer } from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface WordViewProps {
  game: Game
  controller: GameController
  languageLabel: string
}

function WordRecallView({ game, controller, languageLabel }: WordViewProps) {
  const { t, code } = useI18n()
  const [chosen, setChosen] = useState<string | null>(null)
  const content = controller.challenge?.content as WordContent | undefined

  const handleChoice = (option: string) => {
    if (controller.phase !== 'playing' || !content) return
    setChosen(option)
    const correct = evaluateWordAnswer(content, option, code)
    controller.recordAttempt(correct)
    if (correct) {
      controller.notify(content.explanation, 'correct')
      controller.finish()
    } else {
      controller.notify(t('word.wrong'), 'incorrect')
    }
  }

  const showHint = () => {
    if (!content) return
    controller.useHint()
    controller.notify(t('word.hint', { prompt: content.prompt }), 'hint')
  }

  const commandAdapter = createWordCommandAdapter({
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
      spokenInstructions={`${t('word.instructions')} ${t('word.language', { language: languageLabel })}`}
      commandAdapter={commandAdapter}
      extraInstructions={
        <div className="mt-3 space-y-2 text-lg leading-relaxed text-slate-700">
          <p>{t('word.instructions')}</p>
          <p className="text-base text-slate-600">
            {t('word.language', { language: languageLabel })}
          </p>
        </div>
      }
      onEarlyFinish={() => controller.finish({ completed: false })}
    >
      {content && (
        <div>
          <p className="mb-3 text-lg font-semibold text-slate-700">{t('word.yourWord')}</p>
          <p className="flex min-h-20 items-center rounded-2xl border-2 border-teal-200 bg-teal-50 px-6 text-3xl font-bold text-teal-900">
            {content.prompt}
          </p>

          <p className="mb-3 mt-8 text-lg font-semibold text-slate-700">{t('word.question')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {content.options.map((option, index) => (
              <button
                key={`${option}-${index}`}
                type="button"
                data-testid={`word-option-${index}`}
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

export function WordRecallGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'easy'),
    language,
    recommendedDifficulty,
  })

  return (
    <WordRecallView
      key={controller.contentVersion}
      game={game}
      controller={controller}
      languageLabel={language?.trim() || 'English'}
    />
  )
}
