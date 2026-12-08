import { useMemo, useState } from 'react'
import { createStoryCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { StoryContent } from '../../lib/api'
import { Button } from '../ui/Button'
import {
  difficultyFromRecommendation,
  evaluateStoryOrder,
  normalizeAnswer,
  shuffle,
} from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface StoryStep {
  id: string
  text: string
}

interface StoryViewProps {
  game: Game
  controller: GameController
}

function StoryOrderView({ game, controller }: StoryViewProps) {
  const { t, number } = useI18n()
  const [ordered, setOrdered] = useState<StoryStep[]>([])

  const contentKey = controller.challenge?.content_key ?? 'pending'
  const content = controller.challenge?.content as StoryContent | undefined
  const steps = content?.steps
  const allSteps = useMemo<StoryStep[]>(
    () => (steps ?? []).map((text, index) => ({ id: `s${index}`, text })),
    [steps],
  )
  const displaySteps = useMemo(
    () => shuffle(allSteps, `${contentKey}:steps`),
    [allSteps, contentKey],
  )

  const handleStep = (step: StoryStep) => {
    if (controller.phase !== 'playing' || !steps || ordered.some((item) => item.id === step.id)) return
    const expected = steps[ordered.length]
    const correct =
      expected !== undefined && normalizeAnswer(step.text) === normalizeAnswer(expected)
    controller.recordAttempt(correct)
    const next = [...ordered, step]
    setOrdered(next)
    if (correct) {
      const complete = evaluateStoryOrder(steps, next.map((item) => item.text)).complete
      controller.notify(
        complete ? content.explanation || t('story.correct') : t('story.right'),
        'correct',
      )
      if (complete) {
        controller.finish()
      }
    } else {
      controller.notify(t('story.wrongStep'), 'incorrect')
    }
  }

  const moveStep = (index: number, direction: -1 | 1) => {
    if (controller.phase !== 'playing') return
    const target = index + direction
    if (target < 0 || target >= ordered.length) return
    setOrdered((current) => {
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
    controller.notify(t('story.reordered'), 'info')
  }

  const checkOrder = () => {
    if (controller.phase !== 'playing' || !steps) return
    const evaluation = evaluateStoryOrder(
      steps,
      ordered.map((item) => item.text),
    )
    if (evaluation.complete) {
      controller.notify(t('story.correct'), 'correct')
      controller.finish()
    } else {
      controller.notify(
        t('story.partial', {
          correct: number(evaluation.correct),
          total: number(steps.length),
        }),
        'incorrect',
      )
    }
  }

  const showHint = () => {
    if (!content) return
    controller.useHint()
    controller.notify(content.hint, 'hint')
  }

  const commandAdapter = createStoryCommandAdapter({
    displaySteps,
    ordered,
    chooseStep: handleStep,
    moveUp: (index) => moveStep(index, -1),
    moveDown: (index) => moveStep(index, 1),
    checkOrder,
    removeLast: () => setOrdered((current) => current.slice(0, -1)),
    clear: () => setOrdered([]),
    t,
  })

  return (
    <GameShell
      game={game}
      controller={controller}
      progress={steps && steps.length > 0 ? (ordered.length / steps.length) * 100 : 0}
      spokenInstructions={t('story.instructions')}
      commandAdapter={commandAdapter}
      extraInstructions={
        <p className="mt-3 text-lg leading-relaxed text-slate-700">{t('story.instructions')}</p>
      }
      onEarlyFinish={() => controller.finish({ completed: false })}
    >
      {content && (
        <div>
          <p className="mb-3 text-lg font-semibold text-slate-700">{t('story.trail')}</p>
          <ol className="min-h-14 space-y-2 rounded-xl bg-sky-50 p-3" aria-label={t('story.chosenAria')}>
            {ordered.length === 0 ? (
              <li className="text-base text-slate-500">{t('story.none')}</li>
            ) : (
              ordered.map((step, index) => (
                <li
                  key={step.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-teal-200 bg-white p-3"
                >
                  <span className="text-base font-bold text-teal-800">{index + 1}.</span>
                  <span className="flex-1 text-base text-slate-800">{step.text}</span>
                  <button
                    type="button"
                    data-testid={`story-up-${index}`}
                    aria-label={t('story.moveUpAria', { index: number(index + 1) })}
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                    className="min-h-11 min-w-11 rounded-lg border-2 border-sky-200 bg-white px-3 text-lg font-bold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    data-testid={`story-down-${index}`}
                    aria-label={t('story.moveDownAria', { index: number(index + 1) })}
                    disabled={index === ordered.length - 1}
                    onClick={() => moveStep(index, 1)}
                    className="min-h-11 min-w-11 rounded-lg border-2 border-sky-200 bg-white px-3 text-lg font-bold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-40"
                  >
                    ↓
                  </button>
                </li>
              ))
            )}
          </ol>

          <p className="mb-3 mt-7 text-lg font-semibold text-slate-700">{t('story.chooseNext')}</p>
          <div className="grid gap-3">
            {displaySteps.map((step) => {
              const isChosen = ordered.some((item) => item.id === step.id)
              return (
                <button
                  key={step.id}
                  type="button"
                  data-testid={`story-step-${step.id}`}
                  aria-pressed={isChosen}
                  disabled={isChosen}
                  onClick={() => handleStep(step)}
                  className={`${optionClassName} ${
                    isChosen ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : ''
                  }`}
                >
                  {step.text}
                </button>
              )
            })}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="large" onClick={checkOrder} data-testid="story-check">
              {t('story.check')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOrdered([])
                controller.notify(t('story.clear'), 'info')
              }}
            >
              {t('number.restart')}
            </Button>
            <HintButton onClick={showHint} />
          </div>
        </div>
      )}
    </GameShell>
  )
}

export function StoryOrderGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'medium'),
    language,
    recommendedDifficulty,
  })

  return <StoryOrderView key={controller.contentVersion} game={game} controller={controller} />
}
