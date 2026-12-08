import { CalendarDays, Eye, LockKeyhole, Mail, UserRound, UsersRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { LanguagePicker } from '../components/ui/LanguagePicker'
import { useAuth } from '../context/useAuth'
import { DEFAULT_LOCALE, useI18n, type LocaleCode } from '../i18n'

interface FormValues {
  fullName: string
  email: string
  dateOfBirth: string
  caregiverEmail: string
  password: string
  confirmPassword: string
  language: LocaleCode
}

const emptyValues: FormValues = {
  fullName: '',
  email: '',
  dateOfBirth: '',
  caregiverEmail: '',
  password: '',
  confirmPassword: '',
  language: DEFAULT_LOCALE,
}

export function RegisterPage() {
  const navigate = useNavigate()
  const { register, error } = useAuth()
  const { t, setLocale } = useI18n()
  const [values, setValues] = useState<FormValues>(emptyValues)
  const [consent, setConsent] = useState(false)
  const [localError, setLocalError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function update(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setLocalError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const requiredFields: (keyof FormValues)[] = [
      'fullName',
      'email',
      'dateOfBirth',
      'caregiverEmail',
      'password',
      'confirmPassword',
    ]
    if (requiredFields.some((field) => !values[field].trim())) {
      setLocalError(t('register.validationComplete'))
      return
    }
    if (values.password !== values.confirmPassword) {
      setLocalError(t('register.validationMatch'))
      return
    }
    if (values.password.length < 8) {
      setLocalError(t('register.validationLength'))
      return
    }
    if (!consent) {
      setLocalError(t('register.validationConsent'))
      return
    }

    setLocalError('')
    setSubmitting(true)
    const created = await register({
      full_name: values.fullName.trim(),
      email: values.email.trim(),
      password: values.password,
      date_of_birth: values.dateOfBirth || null,
      caregiver_email: values.caregiverEmail.trim(),
      preferred_language: values.language,
    })
    setSubmitting(false)
    if (created) {
      // Restore the saved preference immediately from the session response.
      setLocale(values.language)
      navigate('/dashboard', { replace: true })
    }
  }

  const message = localError || error

  return (
    <AuthLayout
      title={t('register.title')}
      subtitle={t('register.subtitle')}
      footer={
        <p className="text-slate-600">
          {t('register.footerExisting')}{' '}
          <Link
            to="/login"
            className="font-semibold text-teal-700 underline underline-offset-4 hover:text-teal-800"
          >
            {t('register.footerLink')}
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <FormField
          label={t('register.fullName')}
          name="fullName"
          autoComplete="name"
          placeholder={t('register.namePlaceholder')}
          icon={<UserRound className="size-5" aria-hidden="true" />}
          value={values.fullName}
          onChange={(event) => update('fullName', event.target.value)}
        />

        <FormField
          label={t('register.email')}
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t('login.emailPlaceholder')}
          icon={<Mail className="size-5" aria-hidden="true" />}
          value={values.email}
          onChange={(event) => update('email', event.target.value)}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label={t('register.dob')}
            name="dateOfBirth"
            type="date"
            icon={<CalendarDays className="size-5" aria-hidden="true" />}
            value={values.dateOfBirth}
            onChange={(event) => update('dateOfBirth', event.target.value)}
          />
          <FormField
            label={t('register.caregiverEmail')}
            name="caregiverEmail"
            type="email"
            placeholder={t('register.caregiverPlaceholder')}
            icon={<UsersRound className="size-5" aria-hidden="true" />}
            value={values.caregiverEmail}
            onChange={(event) => update('caregiverEmail', event.target.value)}
          />
        </div>

        <LanguagePicker
          id="register-language"
          label={t('register.language')}
          value={values.language}
          onChange={(code) => update('language', code)}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label={t('register.password')}
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder={t('register.passwordPlaceholder')}
            icon={<LockKeyhole className="size-5" aria-hidden="true" />}
            value={values.password}
            onChange={(event) => update('password', event.target.value)}
          />
          <FormField
            label={t('register.confirmPassword')}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder={t('register.repeatPlaceholder')}
            icon={<Eye className="size-5" aria-hidden="true" />}
            value={values.confirmPassword}
            onChange={(event) => update('confirmPassword', event.target.value)}
          />
        </div>

        <label className="flex min-h-12 cursor-pointer items-start gap-3 text-base text-slate-700">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => {
              setConsent(event.target.checked)
              setLocalError('')
            }}
            className="mt-1 size-5 shrink-0 rounded border-sky-200 accent-teal-700"
          />
          <span>{t('register.consent')}</span>
        </label>

        {message && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <Button type="submit" size="large" fullWidth disabled={submitting}>
          {submitting ? t('register.submitting') : t('register.submit')}
        </Button>

        <p className="text-center text-sm text-slate-500">{t('register.secureNote')}</p>
      </form>
    </AuthLayout>
  )
}
