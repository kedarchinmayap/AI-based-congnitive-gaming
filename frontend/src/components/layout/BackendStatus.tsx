import { CircleCheck, CircleAlert, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { checkHealth } from '../../lib/api'

type Status = 'loading' | 'online' | 'offline'

/** Keeps the Phase 1 health check visible in the UI shell. */
export function BackendStatus() {
  const { t } = useI18n()
  const [status, setStatus] = useState<Status>('loading')

  useEffect(() => {
    const controller = new AbortController()

    checkHealth(controller.signal)
      .then(() => {
        if (!controller.signal.aborted) setStatus('online')
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('offline')
      })

    return () => controller.abort()
  }, [])

  if (status === 'loading') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        {t('status.connecting')}
      </span>
    )
  }

  if (status === 'offline') {
    return (
      <span
        className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-800"
        title={t('status.offlineHint')}
      >
        <CircleAlert className="size-4" aria-hidden="true" />
        {t('status.offline')}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-medium text-emerald-800">
      <CircleCheck className="size-4" aria-hidden="true" />
      {t('status.ready')}
    </span>
  )
}
