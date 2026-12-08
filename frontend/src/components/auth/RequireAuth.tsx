/** Guards the existing patient layout so only signed-in patients can reach it. */
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { useI18n } from '../../i18n'

export function RequireAuth() {
  const { status } = useAuth()
  const { t } = useI18n()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sky-50/60 px-4">
        <p role="status" className="text-lg font-semibold text-slate-600">
          {t('auth.loadingSpace')}
        </p>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
