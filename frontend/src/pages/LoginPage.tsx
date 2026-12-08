import { LockKeyhole, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { useAuth } from '../context/useAuth'
import { useI18n } from '../i18n'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, error, status, clearError } = useAuth()
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // RequireAuth records the protected page that redirected the patient here.
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  function clearMessage() {
    setLocalError('')
    clearError()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')

    if (!email.trim() || !password.trim()) {
      setLocalError(t('login.validation'))
      return
    }

    clearMessage()
    setSubmitting(true)
    const signedIn = await login(email.trim(), password)
    setSubmitting(false)
    if (signedIn) navigate(from, { replace: true })
  }

  const message = localError || (status === 'unauthenticated' ? error : '')

  return (
    <AuthLayout
      title={t('login.title')}
      subtitle={t('login.subtitle')}
      footer={
        <p className="text-slate-600">
          {t('login.footerNew')}{' '}
          <Link
            to="/register"
            className="font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-800"
          >
            {t('login.footerLink')}
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <FormField
          label={t('login.email')}
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t('login.emailPlaceholder')}
          icon={<Mail className="size-5" aria-hidden="true" />}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            clearMessage()
          }}
          error={message && !email.trim() ? message : undefined}
        />

        <FormField
          label={t('login.password')}
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder={t('login.passwordPlaceholder')}
          icon={<LockKeyhole className="size-5" aria-hidden="true" />}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            clearMessage()
          }}
          error={message && email.trim() && !password.trim() ? message : undefined}
        />

        <div>
          <button
            type="button"
            onClick={() => setNotice(t('login.forgotNotice'))}
            className="min-h-11 rounded-lg font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {t('login.forgot')}
          </button>
        </div>

        {message && email.trim() && password.trim() && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {message}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
            {notice}
          </p>
        )}

        <Button type="submit" size="large" fullWidth disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </Button>

        <p className="text-center text-sm text-slate-500">{t('login.secureNote')}</p>
      </form>
    </AuthLayout>
  )
}
