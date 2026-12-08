import { useMemo, useState } from 'react'
import { createMemoryCommandAdapter } from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n } from '../../i18n'
import type { MemoryContent } from '../../lib/api'
import { checkMemoryMatch, difficultyFromRecommendation, shuffle } from './engine'
import { GameShell } from './GameShell'
import { optionClassName } from './gameStyles'
import { HintButton } from './gameUi'
import type { GameComponentProps, GameController } from './types'
import { useGameSession } from './useGameSession'

interface MemoryViewProps {
  game: Game
  controller: GameController
}

function MemoryMatchView({ game, controller }: MemoryViewProps) {
  const { t, number } = useI18n()
  const [flipped, setFlipped] = useState<string[]>([])
  const [matched, setMatched] = useState<string[]>([])

  const contentKey = controller.challenge?.content_key ?? 'pending'
  const content = controller.challenge?.content as MemoryContent | undefined
  const cards = content?.cards
  const totalPairs = useMemo(() => new Set((cards ?? []).map((card) => card.pair_id)).size, [cards])
  const displayCards = useMemo(
    () => shuffle(cards ?? [], `${contentKey}:cards`),
    [cards, contentKey],
  )

  const handleCard = (cardId: string) => {
    if (controller.phase !== 'playing') return
    const card = cards?.find((candidate) => candidate.id === cardId)
    if (!card || !cards || matched.includes(card.pair_id) || flipped.includes(cardId)) return

    const base = flipped.length === 2 ? [] : flipped
    const selected = [...base, cardId]
    if (selected.length < 2) {
      setFlipped(selected)
      return
    }

    const isMatch = checkMemoryMatch(selected, cards)
    controller.recordAttempt(isMatch)
    if (isMatch) {
      const pairId = cards.find((candidate) => candidate.id === selected[1])?.pair_id
      const nextMatched = pairId ? [...matched, pairId] : matched
      setMatched(nextMatched)
      setFlipped([])
      controller.notify(content.explanation || t('memory.match'), 'correct')
      if (nextMatched.length === totalPairs) controller.finish()
    } else {
      setFlipped(selected)
      controller.notify(t('memory.mismatch'), 'incorrect')
    }
  }

  const showHint = () => {
    if (controller.phase !== 'playing') return
    controller.useHint()
    const firstUnmatched = displayCards.find((card) => !matched.includes(card.pair_id))
    controller.notify(
      firstUnmatched
        ? t('memory.hintClue', { label: firstUnmatched.label })
        : t('memory.allFound'),
      'hint',
    )
  }

  const commandAdapter = createMemoryCommandAdapter({
    cards: displayCards,
    matchedPairs: matched,
    flipped,
    handleCard,
    t,
  })

  return (
    <GameShell
      game={game}
      controller={controller}
      progress={totalPairs > 0 ? (matched.length / totalPairs) * 100 : 0}
      spokenInstructions={t('memory.instructions')}
      commandAdapter={commandAdapter}
      extraInstructions={
        <p className="mt-3 text-lg leading-relaxed text-slate-700">{t('memory.instructions')}</p>
      }
    >
      <div>
        <p className="mb-4 text-lg font-semibold text-slate-700">
          {t('memory.pairs', {
            found: number(matched.length),
            total: number(totalPairs),
          })}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {displayCards.map((card, index) => {
            const isMatched = matched.includes(card.pair_id)
            const isFaceUp = isMatched || flipped.includes(card.id)
            return (
              <button
                key={card.id}
                type="button"
                data-testid={`memory-card-${card.id}`}
                aria-label={t('memory.cardAria', {
                  index: number(index + 1),
                  face: isFaceUp ? card.label : t('memory.faceDown'),
                  matched: isMatched ? t('memory.matchedSuffix') : '',
                })}
                onClick={() => handleCard(card.id)}
                disabled={isMatched}
                className={`${optionClassName} flex min-h-24 items-center justify-center text-center text-2xl ${
                  isMatched
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : isFaceUp
                      ? 'border-teal-500 bg-teal-50 text-teal-900'
                      : 'border-sky-200 bg-white text-slate-500'
                }`}
              >
                <span aria-hidden="true">{isFaceUp ? card.label : '?'}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-6">
          <HintButton onClick={showHint} />
        </div>
      </div>
    </GameShell>
  )
}

export function MemoryMatchGame({ game, language, recommendedDifficulty }: GameComponentProps) {
  const controller = useGameSession({
    gameType: game.id,
    gameName: game.title,
    fallbackDifficulty: difficultyFromRecommendation(game.difficulty, 'easy'),
    language,
    recommendedDifficulty,
  })

  return <MemoryMatchView key={controller.contentVersion} game={game} controller={controller} />
}
