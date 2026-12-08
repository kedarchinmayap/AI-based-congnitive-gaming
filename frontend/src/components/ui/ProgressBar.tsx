import type { Tone } from '../../data/sampleData'
import { toneBarClasses } from './tones'

interface ProgressBarProps {
  label: string
  value: number
  tone?: Tone
}

export function ProgressBar({ label, value, tone = 'sky' }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-3 w-full overflow-hidden rounded-full bg-sky-100"
    >
      <div
        className={`h-full rounded-full ${toneBarClasses[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}
