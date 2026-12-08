import type { ChartPoint, Tone } from '../../data/sampleData'
import { toneBarClasses } from './tones'

interface BarChartProps {
  data: ChartPoint[]
  ariaLabel: string
  unit?: string
  tone?: Tone
}

export function BarChart({
  data,
  ariaLabel,
  unit = '',
  tone = 'sky',
}: BarChartProps) {
  const max = Math.max(1, ...data.map((point) => point.value))

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex h-52 items-stretch gap-2 sm:gap-4"
    >
      {data.map((point) => (
        <div key={point.label} className="flex min-w-0 flex-1 flex-col items-center">
          <span className="mb-1 text-sm font-semibold text-slate-600">
            {point.value}
            {unit}
          </span>
          <div className="flex w-full flex-1 items-end">
            <div
              className={`w-full rounded-t-lg ${toneBarClasses[tone]}`}
              style={{ height: `${Math.max(4, (point.value / max) * 100)}%` }}
            />
          </div>
          <span className="mt-2 text-sm text-slate-500">{point.label}</span>
        </div>
      ))}
    </div>
  )
}
