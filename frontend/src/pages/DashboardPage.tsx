import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Flame,
  Gamepad2,
  Play,
  Sparkles,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart } from '../components/ui/BarChart'
import { buttonClassName } from '../components/ui/buttonStyles'
import { Card } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { ProgressBar } from '../components/ui/ProgressBar'
import { StatCard } from '../components/ui/StatCard'
import { toneBackgroundClasses } from '../components/ui/tones'
import { useAuth } from '../context/useAuth'
import { games, type Tone } from '../data/sampleData'
import { useI18n } from '../i18n'
import { getDashboard, type DashboardResponse } from '../lib/api'
import { iconForGameType, toneForGameType } from '../lib/gameMeta'

const featuredGame = games[0]

export function DashboardPage() {
  const { session, reportError } = useAuth()
  const { t, number, plural, duration } = useI18n()
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const firstName = data?.first_name ?? session?.profile.full_name.split(' ')[0] ?? t('dashboard.friend')

  useEffect(() => {
    const controller = new AbortController()
    getDashboard(controller.signal)
      .then((summary) => {
        if (!controller.signal.aborted) setData(summary)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) reportError(cause, setError)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reportError])

  const stats: { label: string; value: string; helper: string; icon: LucideIcon; tone: Tone }[] = [
    {
      label: t('dashboard.stat.gamesPlayed'),
      value: number(data?.games_played ?? 0),
      helper: data?.games_played
        ? t('dashboard.stat.completedSessions')
        : t('dashboard.stat.firstGame'),
      icon: Gamepad2,
      tone: 'sky',
    },
    {
      label: t('dashboard.stat.currentStreak'),
      value: plural('unit.day', data?.current_streak ?? 0),
      helper: t('dashboard.stat.personalBest', {
        days: plural('unit.day', data?.best_streak ?? 0),
      }),
      icon: Flame,
      tone: 'amber',
    },
    {
      label: t('dashboard.stat.activeDays'),
      value: number(data?.active_days ?? 0),
      helper: t('dashboard.stat.daysWithPractice'),
      icon: Sparkles,
      tone: 'mint',
    },
    {
      label: t('dashboard.stat.timeSpent'),
      value: duration(data?.total_minutes ?? 0),
      helper: t('dashboard.stat.acrossSessions'),
      icon: Clock,
      tone: 'violet',
    },
  ]

  const goal = data?.daily_goal_minutes ?? 20
  const todayMinutes = data?.daily_minutes ?? 0
  const goalPercent = goal > 0 ? Math.min(100, Math.round((todayMinutes / goal) * 100)) : 0
  const remaining = Math.max(0, goal - todayMinutes)

  return (
    <>
      <PageHeader
        eyebrow={t('dashboard.eyebrow')}
        title={t('dashboard.greeting', { name: firstName })}
        description={t('dashboard.description')}
        action={
          <Link to="/games" className={buttonClassName('secondary')}>
            {t('dashboard.browseGames')}
            <ArrowRight className="size-5" aria-hidden="true" />
          </Link>
        }
      />

      {error && (
        <p role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-base font-medium text-red-700">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="mb-6 text-base text-slate-600">
          {t('dashboard.loading')}
        </p>
      )}

      <section className="mb-8 overflow-hidden rounded-2xl bg-gradient-to-r from-sky-100 to-emerald-100 p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-base font-semibold uppercase tracking-wide text-teal-800">
              {t('dashboard.planEyebrow')}
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              {t('dashboard.planTitle')}
            </h2>
            <p className="mt-2 max-w-xl text-lg leading-relaxed text-slate-700">
              {data?.care_plan ?? t('dashboard.planFallback')}.{' '}
              {data?.is_new
                ? t('dashboard.planNew')
                : t('dashboard.planStreak', {
                    days: plural('unit.day', data?.current_streak ?? 0),
                  })}
            </p>
          </div>
          <Link to="/games" className={buttonClassName('primary', 'large')}>
            <Play className="size-5" aria-hidden="true" />
            {t('dashboard.continuePlaying')}
          </Link>
        </div>
      </section>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="mb-8 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{t('dashboard.week.title')}</h2>
              <p className="mt-1 text-base text-slate-600">{t('dashboard.week.description')}</p>
            </div>
            <span className="rounded-full bg-sky-100 px-3 py-1.5 text-sm font-semibold text-sky-800">
              {t('dashboard.week.minutes', { value: number(data?.weekly_minutes ?? 0) })}
            </span>
          </div>
          <BarChart
            data={data?.weekly_activity ?? []}
            ariaLabel={t('dashboard.week.aria')}
            unit="m"
          />
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-emerald-100 p-3 text-emerald-700">
              <Target className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{t('dashboard.goal.title')}</h2>
              <p className="text-sm text-slate-600">
                {t('dashboard.goal.description', { minutes: plural('unit.minute', goal) })}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-slate-800">
                {t('dashboard.goal.today', {
                  today: number(todayMinutes),
                  goal: number(goal),
                })}
              </span>
              <span className="text-base font-bold text-teal-700">{number(goalPercent)}%</span>
            </div>
            <ProgressBar label={t('dashboard.goal.aria')} value={goalPercent} tone="mint" />
          </div>

          <div className="mt-6 flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-amber-900">
            <Flame className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
            <p className="text-base leading-relaxed">
              {data?.is_new
                ? t('dashboard.goal.new')
                : remaining > 0
                  ? t('dashboard.goal.remaining', {
                      minutes: plural('unit.moreMinute', remaining),
                    })
                  : t('dashboard.goal.reached')}
            </p>
          </div>

          <Link
            to="/progress"
            className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-800"
          >
            {t('dashboard.progressLink')}
            <ArrowRight className="size-5" aria-hidden="true" />
          </Link>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-slate-900">{t('dashboard.recent.title')}</h2>
            <Link
              to="/progress"
              className="min-h-11 rounded-lg px-2 font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-800"
            >
              {t('dashboard.recent.viewAll')}
            </Link>
          </div>
          <ul className="divide-y divide-sky-100">
            {data?.recent_activity.length
              ? data.recent_activity.map(({ id, title, detail, when, game_type }) => {
                  const Icon = iconForGameType(game_type)
                  return (
                    <li key={id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                      <span
                        className={`shrink-0 rounded-xl p-3 ${toneBackgroundClasses[toneForGameType(game_type)]}`}
                      >
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-semibold text-slate-900">{title}</p>
                        <p className="text-sm text-slate-600">{detail}</p>
                      </div>
                      <p className="shrink-0 text-sm text-slate-500">{when}</p>
                    </li>
                  )
                })
              : (
                  <li className="py-4 text-base text-slate-600">{t('dashboard.recent.empty')}</li>
                )}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="text-2xl font-bold text-slate-900">{t('dashboard.keepGoing.title')}</h2>
          <p className="mt-1 text-base text-slate-600">{t('dashboard.keepGoing.description')}</p>

          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-3">
              <CalendarCheck className="mt-0.5 size-6 shrink-0 text-teal-700" aria-hidden="true" />
              <div>
                <p className="text-lg font-semibold text-slate-900">
                  {t('dashboard.keepGoing.activeDays', {
                    days: plural('unit.activeDay', data?.active_days ?? 0),
                  })}
                </p>
                <p className="text-sm text-slate-600">
                  {t('dashboard.keepGoing.practised', {
                    days: plural('unit.day', data?.active_days ?? 0),
                  })}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Flame className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
              <div>
                <p className="text-lg font-semibold text-slate-900">
                  {t('dashboard.keepGoing.streak', {
                    days: plural('unit.day', data?.current_streak ?? 0),
                  })}
                </p>
                <p className="text-sm text-slate-600">
                  {t('dashboard.keepGoing.longest', {
                    days: plural('unit.day', data?.best_streak ?? 0),
                  })}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-7 rounded-xl border border-sky-100 bg-sky-50 p-4">
            <p className="text-base font-semibold text-slate-900">
              {t('dashboard.suggested.title')}
            </p>
            <p className="mt-1 text-lg text-slate-700">{t(featuredGame.titleKey)}</p>
            <p className="mt-1 text-sm text-slate-600">
              {t('dashboard.suggested.about', {
                minutes: number(featuredGame.durationMinutes),
                difficulty: t(featuredGame.difficultyKey),
              })}
            </p>
            <Link to="/games" className={buttonClassName('primary', 'default', true)}>
              {t('dashboard.suggested.cta')}
            </Link>
          </div>
        </Card>
      </div>
    </>
  )
}
