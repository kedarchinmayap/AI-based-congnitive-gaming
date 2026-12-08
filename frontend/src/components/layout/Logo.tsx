import { Activity } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../../i18n'

export function Logo({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  return (
    <Link
      to="/dashboard"
      className="flex items-center gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600"
    >
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
        <Activity className="size-6" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-lg font-bold text-slate-900">{t('app.name')}</span>
          <span className="block text-sm text-slate-500">{t('app.tagline')}</span>
        </span>
      )}
    </Link>
  )
}
