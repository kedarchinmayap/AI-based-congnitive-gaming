/** Route-level page that resolves a catalogue id to its playable game. */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AttentionSortGame } from '../components/games/AttentionSortGame'
import { MemoryMatchGame } from '../components/games/MemoryMatchGame'
import { NumberTrailGame } from '../components/games/NumberTrailGame'
import { PatternPuzzleGame } from '../components/games/PatternPuzzleGame'
import { StoryOrderGame } from '../components/games/StoryOrderGame'
import { WordRecallGame } from '../components/games/WordRecallGame'
import { buttonClassName } from '../components/ui/buttonStyles'
import { Card } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { games } from '../data/sampleData'
import { contentLanguage, useI18n } from '../i18n'
import { getGameRecommendations, type GameRecommendations } from '../lib/api'

export function GamePage() {
  const { gameId } = useParams<{ gameId: string }>()
  const { t, code } = useI18n()
  const [recommendations, setRecommendations] = useState<GameRecommendations | null>(null)

  useEffect(() => {
    let active = true
    getGameRecommendations()
      .then((result) => {
        if (active) setRecommendations(result)
      })
      .catch(() => {
        // The catalogue difficulty remains the fallback.
        if (active) setRecommendations({})
      })
    return () => {
      active = false
    }
  }, [])

  const game = games.find((candidate) => candidate.id === gameId)

  if (!game) {
    return (
      <>
        <PageHeader
          eyebrow={t('game.notFound.eyebrow')}
          title={t('game.notFound.title')}
          description={t('game.notFound.description')}
        />
        <Card>
          <Link to="/games" className={buttonClassName('primary', 'large')}>
            {t('common.backToGames')}
          </Link>
        </Card>
      </>
    )
  }

  if (recommendations === null) {
    return (
      <Card>
        <p role="status" className="text-lg text-slate-600">
          {t('game.loading')}
        </p>
      </Card>
    )
  }

  const props = {
    game,
    // The challenge API has always received an English language label.
    language: contentLanguage(code),
    // `null` tells the game hook recommendations are already loaded, so it
    // must not issue a second identical request when none match this game.
    recommendedDifficulty: recommendations[game.id] ?? null,
  }

  switch (game.id) {
    case 'memory-match':
      return <MemoryMatchGame {...props} />
    case 'attention-sort':
      return <AttentionSortGame {...props} />
    case 'pattern-puzzle':
      return <PatternPuzzleGame {...props} />
    case 'word-recall':
      return <WordRecallGame {...props} />
    case 'number-trail':
      return <NumberTrailGame {...props} />
    case 'story-order':
      return <StoryOrderGame {...props} />
    default:
      return null
  }
}
