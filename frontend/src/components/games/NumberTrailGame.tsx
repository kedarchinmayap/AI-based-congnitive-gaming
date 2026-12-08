import { useMemo, useState } from 'react'
import { createNumberCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { NumberContent } from '../../lib/api'
import { Button } from '../ui/Button'
import { difficultyFromRecommendation, evaluateNumberOrder, shuffle } from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface NumberViewProps {
  game: Game
  controller: GameController
}

function NumberTrailView({ game, controller }: NumberViewProps) {
  const { t } = useI18n()
  const [orderedIds, setOrderedIds] = useState<string[]>([])

  const contentKey = controller.challenge?.content_key ?? 'pending'
  const content = controller.challenge?.content as NumberContent | undefined
  const items = content?.items
  const displayItems = useMemo(
    () => shuffle(items ?? [], `${contentKey}:items`),
    [items, contentKey],
  )

  const handleItem = (id: string) => {
    if (controller.phase !== 'playing' || !content || orderedIds.includes(id)) return
    const expected = evaluateNumberOrder(content, orderedIds).nextExpected
    const correct = expected === id
    controller.recordAttempt(correct)
    if (!correct) {
      controller.notify(t('number.wrong'), 'incorrect')
      return
    }
    const next = [...orderedIds, id]
    setOrderedIds(next)
    const complete = evaluateNumberOrder(content, next).complete
    controller.notify(
      complete ? content.explanation || t('number.right') : t('number.right'),
      'correct',
    )
    if (complete) controller.finish()
  }

  const moveBack = () => {
    if (controller.phase !== 'playing' || orderedIds.length === 0) return
    setOrderedIds((current) => current.slice(0, -1))
    controller.notify(t('number.undoNotice'), 'info')
  }

  const showHint = () => {
    if (!content) return
    controller.useHint()
    controller.notify(content.hint, 'hint')
  }

  const labelFor = (id: string) => items?.find((item) => item.id === id)?.label ?? ''

  const commandAdapter = createNumberCommandAdapter({
    items: items ?? [],
    orderedIds,
    select: handleItem,
    undo: moveBack,
    clear: () => setOrderedIds([]),
    t,
  })

  return (
    <GameShell
      game={game}
      controller={controller}
      progress={items && items.length > 0 ? (orderedIds.length / items.length) * 100 : 0}
      spokenInstructions={t('number.instructions')}
      commandAdapter={commandAdapter}
      extraInstructions={
        <p className="mt-3 text-lg leading-relaxed text-slate-700">{t('number.instructions')}</p>
      }
      onEarlyFinish={() => controller.finish({ completed: false })}
    >
      {content && (
        <div>
          <p className="mb-3 text-lg font-semibold text-slate-700">{t('number.trail')}</p>
          <div
            className="flex min-h-14 flex-wrap gap-2 rounded-xl bg-sky-50 p-3"
            aria-label={t('number.chosenAria')}
          >
            {orderedIds.length === 0 ? (
              <span className="text-base text-slate-500">{t('number.none')}</span>
            ) : (
              orderedIds.map((id) => (
                <span
                  key={id}
                  className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border-2 border-teal-300 bg-white px-3 text-lg font-bold text-teal-900"
                >
                  {labelFor(id)}
                </span>
              ))
            )}
          </div>

          <p className="mb-3 mt-7 text-lg font-semibold text-slate-700">{t('number.chooseNext')}</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {displayItems.map((item) => {
              const isChosen = orderedIds.includes(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`number-item-${item.id}`}
                  aria-label={t('number.itemAria', {
                    label: item.label,
                    chosen: isChosen ? t('number.chosenSuffix') : '',
                  })}
                  disabled={isChosen}
                  onClick={() => handleItem(item.id)}
                  className={`${optionClassName} flex min-h-16 items-center justify-center text-center text-2xl ${
                    isChosen ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : ''
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={moveBack} disabled={orderedIds.length === 0}>
              {t('number.back')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOrderedIds([])
                controller.notify(t('number.clearNotice'), 'info')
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

export function NumberTrailGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'hard'),
    language,
    recommendedDifficulty,
  })

  return <NumberTrailView key={controller.contentVersion} game={game} controller={controller} />
}
