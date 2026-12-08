import {
  ArrowUpRight,
  Award,
  CalendarDays,
  ChartNoAxesCombined,
  Flame,
  Sparkles,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { BarChart } from '../components/ui/BarChart'
import { Card } from '../components/ui/Card'
import { PageHeader } from '../components/ui/PageHeader'
import { ProgressBar } from '../components/ui/ProgressBar'
import { StatCard } from '../components/ui/StatCard'
import { toneBackgroundClasses } from '../components/ui/tones'
import { useAuth } from '../context/useAuth'
import type { Tone } from '../data/sampleData'
import { useI18n, type TranslationKey } from '../i18n'
import { getProgress, type ProgressResponse } from '../lib/api'
import { iconForGameType, toneForGameType } from '../lib/gameMeta'

// Canonical API range values stay unchanged; only their labels are translated.
const ranges = ['Week', 'Month', '3 months'] as const
type RangeLabel = (typeof ranges)[number]

const rangeKeys: Record<RangeLabel, TranslationKey> = {
  Week: 'progress.range.week',
  Month: 'progress.range.month',
  '3 months': 'progress.range.threeMonths',
}

function milestoneIcon(id: string): LucideIcon {
  if (id.startsWith('streak')) return Flame
  if (id.startsWith('sessions')) return Trophy
  return Sparkles
}

function milestoneTone(id: string): Tone {
  if (id.startsWith('streak')) return 'amber'
  if (id.startsWith('sessions')) return 'sky'
  return 'mint'
}

export function ProgressPage() {
  const { t, number, plural } = useI18n()
  const { reportError } = useAuth()
  const [rangeIndex, setRangeIndex] = useState(0)
  const [data, setData] = useState<ProgressResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const rangeLabel: RangeLabel = ranges[rangeIndex]

  useEffect(() => {
    const controller = new AbortController()
    getProgress(rangeLabel.toLowerCase(), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) reportError(cause, setError)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [rangeLabel, reportError])

  const stats: { label: string; value: string; helper: string; icon: LucideIcon; tone: Tone }[] = [
    {
      label: t('progress.stat.averageScore'),
      value: number(data?.average_score ?? 0),
      helper: t('progress.stat.acrossCompleted'),
      icon: Target,
      tone: 'sky',
    },
    {
      label: t('progress.stat.improvement'),
      value: `${(data?.improvement ?? 0) >= 0 ? '+' : ''}${number(data?.improvement ?? 0)}%`,
      helper: t('progress.stat.vsPrevious'),
      icon: ArrowUpRight,
      tone: 'mint',
    },
    {
      label: t('progress.stat.sessions'),
      value: number(data?.sessions ?? 0),
      helper: t('progress.stat.gamesFinished'),
      icon: CalendarDays,
      tone: 'violet',
    },
    {
      label: t('progress.stat.consistency'),
      value: `${number(data?.consistency ?? 0)}%`,
      helper: t('progress.stat.practisedDays'),
      icon: ChartNoAxesCombined,
      tone: 'amber',
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow={t('progress.eyebrow')}
        title={t('progress.title')}
        description={t('progress.description')}
        action={
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('progress.rangeAria')}>
            {ranges.map((option, index) => (
              <button
                key={option}
                type="button"
                aria-pressed={rangeIndex === index}
                onClick={() => {
                  setRangeIndex(index)
                  // Batched with the range change so old numbers are never
                  // shown under the newly selected range label.
                  setData(null)
                  setLoading(true)
                  setError('')
                }}
                className={[
                  'min-h-12 rounded-xl px-5 text-base font-semibold transition-colors',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600',
                  rangeIndex === index
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'bg-white text-slate-600 ring-2 ring-sky-100 hover:bg-sky-50',
                ].join(' ')}
              >
                {t(rangeKeys[option])}
              </button>
            ))}
          </div>
        }
      />

      {error && (
        <p role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-base font-medium text-red-700">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="mb-6 text-base text-slate-600">
          {t('progress.loading')}
        </p>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="mb-8 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">{t('progress.scores.title')}</h2>
            <p className="mt-1 text-base text-slate-600">
              {t('progress.scores.description', { range: t(rangeKeys[rangeLabel]) })}
            </p>
          </div>
          <BarChart
            data={data?.chart ?? []}
            ariaLabel={t('progress.scores.aria', { range: t(rangeKeys[rangeLabel]) })}
            tone="sky"
          />
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-emerald-100 p-3 text-emerald-700">
              <Trophy className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{t('progress.summary.title')}</h2>
              <p className="text-sm text-slate-600">{t('progress.summary.subtitle')}</p>
            </div>
          </div>
          <p className="mt-6 text-lg leading-relaxed text-slate-700">
            {t('progress.summary.part1')}
            <strong>{number(data?.average_score ?? 0)}</strong>
            {t('progress.summary.part2')}
            <strong className="text-teal-700">{number(data?.improvement ?? 0)}%</strong>
            {t('progress.summary.part3')}
          </p>
          <div className="mt-6 rounded-xl bg-sky-50 p-4">
            <p className="text-base font-semibold text-sky-900">{t('progress.streak.title')}</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {plural('unit.day', data?.current_streak ?? 0)}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {t('progress.streak.personalBest', {
                days: plural('unit.day', data?.best_streak ?? 0),
              })}
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-2xl font-bold text-slate-900">{t('progress.skills.title')}</h2>
          <p className="mt-1 text-base text-slate-600">{t('progress.skills.description')}</p>
          <div className="mt-6 space-y-6">
            {data?.skills.length
              ? data.skills.map((skill) => {
                  const Icon = iconForGameType(skill.game_type)
                  const tone = toneForGameType(skill.game_type)
                  return (
                    <div key={skill.game_type}>
                      <div className="mb-2 flex items-center justify-between gap-4">
                        <span className="flex items-center gap-3 text-lg font-semibold text-slate-800">
                          <span className={`rounded-lg p-2 ${toneBackgroundClasses[tone]}`}>
                            <Icon className="size-5" aria-hidden="true" />
                          </span>
                          {skill.name}
                        </span>
                        <span className="text-lg font-bold text-slate-900">
                          {number(skill.score)}%
                        </span>
                      </div>
                      <ProgressBar
                        label={t('progress.skills.aria', { name: skill.name })}
                        value={skill.score}
                        tone={tone}
                      />
                    </div>
                  )
                })
              : (
                  <p className="text-base text-slate-600">{t('progress.skills.empty')}</p>
                )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-amber-100 p-3 text-amber-700">
              <Award className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{t('progress.milestones.title')}</h2>
              <p className="text-base text-slate-600">{t('progress.milestones.description')}</p>
            </div>
          </div>
          <ul className="mt-6 space-y-4">
            {data?.milestones.length
              ? data.milestones.map(({ id, title, detail, when }) => {
                  const Icon = milestoneIcon(id)
                  const tone = milestoneTone(id)
                  return (
                    <li key={id} className="flex items-start gap-4 rounded-xl bg-sky-50/70 p-4">
                      <span className={`shrink-0 rounded-xl p-2.5 ${toneBackgroundClasses[tone]}`}>
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-semibold text-slate-900">{title}</p>
                        <p className="text-sm text-slate-600">{detail}</p>
                      </div>
                      <span className="shrink-0 text-sm text-slate-500">{when}</span>
                    </li>
                  )
                })
              : (
                  <li className="rounded-xl bg-sky-50/70 p-4 text-base text-slate-600">
                    {t('progress.milestones.empty')}
                  </li>
                )}
          </ul>
        </Card>
      </div>
    </>
  )
}
