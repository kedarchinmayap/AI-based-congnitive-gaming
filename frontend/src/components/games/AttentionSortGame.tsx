import { useState } from 'react'
import { createAttentionCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { AttentionContent } from '../../lib/api'
import { Button } from '../ui/Button'
import { difficultyFromRecommendation, evaluateAttentionSelection } from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface AttentionViewProps {
  game: Game
  controller: GameController
}

function AttentionSortView({ game, controller }: AttentionViewProps) {
  const { t, number } = useI18n()
  const [selected, setSelected] = useState<string[]>([])
  const content = controller.challenge?.content as AttentionContent | undefined

  const toggleItem = (id: string) => {
    if (controller.phase !== 'playing') return
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const checkChoices = () => {
    if (controller.phase !== 'playing' || !content) return
    if (selected.length === 0) {
      controller.notify(t('attention.chooseOne'), 'info')
      return
    }
    const evaluation = evaluateAttentionSelection(content, selected)
    for (const item of content.items) {
      if (selected.includes(item.id)) controller.recordAttempt(item.is_target)
      else if (item.is_target) controller.recordAttempt(false)
    }
    if (evaluation.isCorrect) {
      controller.notify(content.explanation || t('attention.correct'), 'correct')
      controller.finish()
    } else {
      controller.notify(
        t('attention.partial', {
          correct: number(evaluation.correct),
          total: number(evaluation.correct + evaluation.missed),
        }),
        'incorrect',
      )
    }
  }

  const showHint = () => {
    if (!content) return
    controller.useHint()
    controller.notify(t('attention.hint', { target: content.target }), 'hint')
  }

  const commandAdapter = createAttentionCommandAdapter({
    items: content?.items ?? [],
    selected,
    toggleItem,
    clearSelection: () => setSelected([]),
    submit: checkChoices,
    t,
  })

  return (
    <GameShell
      game={game}
      controller={controller}
      spokenInstructions={t('attention.instructions')}
      commandAdapter={commandAdapter}
      extraInstructions={
        <p className="mt-3 text-lg leading-relaxed text-slate-700">{t('attention.instructions')}</p>
      }
      onEarlyFinish={() => controller.finish({ completed: false })}
    >
      {content && (
        <div>
          <p className="mb-3 text-lg font-semibold text-slate-700">{t('attention.find')}</p>
          <p className="flex min-h-16 items-center rounded-2xl border-2 border-teal-200 bg-teal-50 px-6 text-2xl font-bold text-teal-900">
            {content.target}
          </p>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {content.items.map((item) => {
              const isSelected = selected.includes(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`attention-item-${item.id}`}
                  aria-pressed={isSelected}
                  onClick={() => toggleItem(item.id)}
                  className={`${optionClassName} ${
                    isSelected ? 'border-teal-600 bg-teal-50 text-teal-900' : ''
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="large" onClick={checkChoices} data-testid="attention-submit">
              {t('attention.check')}
            </Button>
            <HintButton onClick={showHint} />
          </div>
        </div>
      )}
    </GameShell>
  )
}

export function AttentionSortGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'medium'),
    language,
    recommendedDifficulty,
  })

  return <AttentionSortView key={controller.contentVersion} game={game} controller={controller} />
}
