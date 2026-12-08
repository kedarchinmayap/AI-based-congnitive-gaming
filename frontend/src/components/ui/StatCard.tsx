import type { LucideIcon } from 'lucide-react'
import { Card } from './Card'
import { toneBackgroundClasses } from './tones'

interface StatCardProps {
  label: string
  value: string
  helper: string
  icon: LucideIcon
  tone: keyof typeof toneBackgroundClasses
}

export function StatCard({ label, value, helper, icon: Icon, tone }: StatCardProps) {
  return (
    <Card className="flex items-start gap-4">
      <span className={`shrink-0 rounded-xl p-3 ${toneBackgroundClasses[tone]}`}>
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-base font-medium text-slate-600">{label}</p>
        <p className="mt-1 text-3xl font-bold leading-tight text-slate-900">{value}</p>
        <p className="mt-1 text-sm text-slate-500">{helper}</p>
      </div>
    </Card>
  )
}
