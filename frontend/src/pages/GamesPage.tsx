import { Check, Clock, Play, Sparkles, Trophy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { toneBackgroundClasses } from '../components/ui/tones'
import { useAuth } from '../context/useAuth'
import { games, type GameCategory } from '../data/sampleData'
import { useI18n, type TranslationKey } from '../i18n'
import { listSessions } from '../lib/api'

type Filter = 'All' | GameCategory

const filters: Filter[] = ['All', 'Memory', 'Attention', 'Problem solving', 'Language']

const filterKeys: Record<Filter, TranslationKey> = {
  All: 'games.filter.all',
  Memory: 'games.filter.memory',
  Attention: 'games.filter.attention',
  'Problem solving': 'games.filter.problemSolving',
  Language: 'games.filter.language',
}

export function GamesPage() {
  const { t, number } = useI18n()
  const { reportError } = useAuth()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('All')
  const [notice, setNotice] = useState('')
  const [bestScores, setBestScores] = useState<Record<string, number>>({})

  useEffect(() => {
    const controller = new AbortController()
    listSessions()
      .then((sessions) => {
        if (controller.signal.aborted) return
        const best: Record<string, number> = {}
        for (const session of sessions) {
          if (session.completed && session.score != null) {
            best[session.game_type] = Math.max(best[session.game_type] ?? 0, session.score)
          }
        }
        setBestScores(best)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) reportError(cause, setNotice)
      })
    return () => controller.abort()
  }, [reportError])

  const visibleGames = useMemo(
    () => (filter === 'All' ? games : games.filter((game) => game.category === filter)),
    [filter],
  )

  return (
    <>
      <PageHeader
        eyebrow={t('games.eyebrow')}
        title={t('games.title')}
        description={t('games.description')}
      />

      <div className="mb-6 flex flex-wrap gap-3" role="group" aria-label={t('games.filterAria')}>
        {filters.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={filter === option}
            onClick={() => {
              setFilter(option)
              setNotice('')
            }}
            className={[
              'flex min-h-12 items-center gap-2 rounded-full border-2 px-5 text-base font-semibold',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600',
              filter === option
                ? 'border-teal-700 bg-teal-700 text-white'
                : 'border-sky-100 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50',
            ].join(' ')}
          >
            {filter === option && <Check className="size-4" aria-hidden="true" />}
            {t(filterKeys[option])}
          </button>
        ))}
      </div>

      {notice && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-sky-100 bg-white p-4 text-base text-sky-900 shadow-sm"
        >
          {notice}
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleGames.map((game) => {
          const Icon = game.icon
          const best = bestScores[game.id]
          const title = t(game.titleKey)
          return (
            <Card key={game.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-4">
                <span className={`rounded-xl p-3 ${toneBackgroundClasses[game.tone]}`}>
                  <Icon className="size-8" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600">
                  {t(game.difficultyKey)}
                </span>
              </div>

              <h2 className="mt-5 text-2xl font-bold text-slate-900">{title}</h2>
              <p className="mt-2 flex-1 text-base leading-relaxed text-slate-600">
                {t(game.descriptionKey)}
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                <span className="rounded-full bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-800">
                  {t(game.categoryKey)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800">
                  <Clock className="size-4" aria-hidden="true" />
                  {t('games.duration', { minutes: number(game.durationMinutes) })}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-sky-100 pt-4 text-base text-slate-600">
                <Trophy className="size-5 text-amber-500" aria-hidden="true" />
                {best == null ? (
                  <span>{t('games.notPlayed')}</span>
                ) : (
                  <span>
                    {t('games.bestScore', { score: number(best) })}
                  </span>
                )}
              </div>

              <Button
                type="button"
                className="mt-5"
                fullWidth
                onClick={() => navigate(`/games/${game.id}`)}
              >
                <Play className="size-5" aria-hidden="true" />
                {t('games.play', { title })}
              </Button>
            </Card>
          )
        })}
      </div>

      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 sm:p-6">
        <Sparkles className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden="true" />
        <div>
          <p className="text-lg font-semibold text-emerald-900">{t('games.reminder.title')}</p>
          <p className="mt-1 text-base leading-relaxed text-emerald-900/80">
            {t('games.reminder.text')}
          </p>
        </div>
      </div>
    </>
  )
}
