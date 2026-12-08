import {
  Cake,
  HeartPulse,
  Mail,
  MapPin,
  Pencil,
  Phone,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { buttonClassName } from '../components/ui/buttonStyles'
import { Card } from '../components/ui/Card'
import { FormField } from '../components/ui/FormField'
import { LanguagePicker } from '../components/ui/LanguagePicker'
import { PageHeader } from '../components/ui/PageHeader'
import { useAuth } from '../context/useAuth'
import {
  DEFAULT_LOCALE,
  displayLanguageName,
  resolveLocale,
  useI18n,
  type TranslationKey,
} from '../i18n'
import {
  getProfile,
  updateProfile,
  type ProfileResponse,
  type ProfileUpdate,
} from '../lib/api'

interface DetailRow {
  label: string
  value: string
  icon: LucideIcon
}

type PreferenceKey = 'largeText' | 'highContrast' | 'reminders' | 'sound'

const preferenceOptions: {
  key: PreferenceKey
  labelKey: TranslationKey
  hintKey: TranslationKey
}[] = [
  {
    key: 'largeText',
    labelKey: 'profile.option.largeText.label',
    hintKey: 'profile.option.largeText.hint',
  },
  {
    key: 'highContrast',
    labelKey: 'profile.option.highContrast.label',
    hintKey: 'profile.option.highContrast.hint',
  },
  {
    key: 'reminders',
    labelKey: 'profile.option.reminders.label',
    hintKey: 'profile.option.reminders.hint',
  },
  {
    key: 'sound',
    labelKey: 'profile.option.sound.label',
    hintKey: 'profile.option.sound.hint',
  },
]

interface EditForm {
  full_name: string
  preferred_language: string
  date_of_birth: string
  caregiver_email: string
  phone: string
  address: string
  condition: string
  care_plan: string
  emergency_contact_name: string
  emergency_contact_relation: string
  emergency_contact_phone: string
}

const emptyForm: EditForm = {
  full_name: '',
  preferred_language: DEFAULT_LOCALE,
  date_of_birth: '',
  caregiver_email: '',
  phone: '',
  address: '',
  condition: '',
  care_plan: '',
  emergency_contact_name: '',
  emergency_contact_relation: '',
  emergency_contact_phone: '',
}

const asText = (value: string | null) => value ?? ''
const optional = (value: string) => value.trim() || null

export function ProfilePage() {
  const { session, reportError, updateSession } = useAuth()
  const { t, code, number, date: formatDate, monthYear: formatMonth } = useI18n()
  const [profile, setProfile] = useState<ProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<EditForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [preferences, setPreferences] = useState<Record<PreferenceKey, boolean>>({
    largeText: true,
    highContrast: false,
    reminders: true,
    sound: false,
  })

  const email = session?.user.email ?? ''
  const storedLanguage = profile?.preferred_language ?? session?.profile.preferred_language

  useEffect(() => {
    const controller = new AbortController()
    getProfile()
      .then((result) => {
        if (!controller.signal.aborted) setProfile(result)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) reportError(cause, setError)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reportError])

  function toggle(key: PreferenceKey) {
    setPreferences((current) => ({ ...current, [key]: !current[key] }))
  }

  function startEditing() {
    setNotice('')
    setError('')
    setForm({
      full_name: profile?.full_name ?? '',
      preferred_language: resolveLocale(storedLanguage ?? code),
      date_of_birth: asText(profile?.date_of_birth ?? null),
      caregiver_email: asText(profile?.caregiver_email ?? null),
      phone: asText(profile?.phone ?? null),
      address: asText(profile?.address ?? null),
      condition: asText(profile?.condition ?? null),
      care_plan: asText(profile?.care_plan ?? null),
      emergency_contact_name: asText(profile?.emergency_contact_name ?? null),
      emergency_contact_relation: asText(profile?.emergency_contact_relation ?? null),
      emergency_contact_phone: asText(profile?.emergency_contact_phone ?? null),
    })
    setEditing(true)
  }

  async function saveProfile() {
    if (!form.full_name.trim()) {
      setError(t('profile.nameRequired'))
      return
    }
    setError('')
    setSaving(true)
    const payload: ProfileUpdate = {
      full_name: form.full_name.trim(),
      preferred_language: resolveLocale(form.preferred_language),
      date_of_birth: optional(form.date_of_birth),
      caregiver_email: optional(form.caregiver_email),
      phone: optional(form.phone),
      address: optional(form.address),
      condition: optional(form.condition),
      care_plan: optional(form.care_plan),
      emergency_contact_name: optional(form.emergency_contact_name),
      emergency_contact_relation: optional(form.emergency_contact_relation),
      emergency_contact_phone: optional(form.emergency_contact_phone),
    }
    try {
      const updated = await updateProfile(payload)
      setProfile(updated)
      if (session) updateSession({ ...session, profile: updated })
      setEditing(false)
      setNotice(t('profile.saved'))
    } catch (cause: unknown) {
      reportError(cause, setError)
    } finally {
      setSaving(false)
    }
  }

  const fullName = profile?.full_name ?? session?.profile.full_name ?? t('profile.fallbackName')
  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
  const ageLine =
    profile?.age != null
      ? t('profile.yearsOld', { age: number(profile.age) })
      : t('profile.ageUnknown')
  const condition = profile?.condition || t('profile.conditionFallback')
  const carePlan = profile?.care_plan || t('profile.carePlanFallback')
  const joined = profile ? formatMonth(profile.created_at) : ''
  const notProvided = t('common.notProvided')

  const personalDetails: DetailRow[] = [
    {
      label: t('profile.field.fullName'),
      value: profile?.full_name ?? notProvided,
      icon: UsersRound,
    },
    {
      label: t('profile.field.dob'),
      value: formatDate(profile?.date_of_birth ?? null),
      icon: Cake,
    },
    { label: t('profile.details.email'), value: email || notProvided, icon: Mail },
    { label: t('profile.field.phone'), value: profile?.phone ?? notProvided, icon: Phone },
    { label: t('profile.field.address'), value: profile?.address ?? notProvided, icon: MapPin },
  ]

  const caregiverName = profile?.emergency_contact_name ?? t('profile.care.fallbackName')
  const caregiverRelation = profile?.emergency_contact_relation ?? t('profile.care.fallbackRelation')
  const caregiverEmail = profile?.caregiver_email ?? null
  const emergencyPhone = profile?.emergency_contact_phone ?? null

  return (
    <>
      <PageHeader
        eyebrow={t('profile.eyebrow')}
        title={t('profile.title')}
        description={t('profile.description')}
        action={
          <div className="flex flex-wrap gap-3">
            <Link to="/settings" className={buttonClassName('secondary')}>
              {t('profile.settingsLink')}
            </Link>
            <Button
              type="button"
              onClick={() => (editing ? setEditing(false) : startEditing())}
            >
              <Pencil className="size-5" aria-hidden="true" />
              {editing ? t('profile.cancelEditing') : t('profile.edit')}
            </Button>
          </div>
        }
      />

      {notice && (
        <p
          role="status"
          className="mb-6 rounded-xl border border-sky-100 bg-white p-4 text-base text-sky-900 shadow-sm"
        >
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-base font-medium text-red-700">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="mb-6 text-base text-slate-600">
          {t('profile.loading')}
        </p>
      )}

      <Card className="mb-6 overflow-hidden !p-0">
        <div className="bg-gradient-to-r from-sky-100 to-emerald-100 px-6 py-8 sm:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="inline-flex size-20 shrink-0 items-center justify-center rounded-full bg-white text-2xl font-bold text-teal-700 shadow-sm">
              {initials}
            </span>
            <div>
              <h2 className="text-3xl font-bold text-slate-900">{fullName}</h2>
              <p className="mt-1 text-lg text-slate-700">
                {ageLine} · {condition}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-sky-800">
                  {t('profile.memberSince', { date: joined })}
                </span>
                <span className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-emerald-800">
                  {t('profile.carePlanActive')}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-3 text-slate-700">
            <HeartPulse className="size-6 text-teal-700" aria-hidden="true" />
            <span className="text-lg">{carePlan}</span>
          </div>
          <p className="text-sm text-slate-500">{t('profile.reviewed')}</p>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {editing ? (
          <Card>
            <h2 className="text-2xl font-bold text-slate-900">{t('profile.edit.title')}</h2>
            <p className="mt-1 text-base text-slate-600">{t('profile.edit.description')}</p>
            <div className="mt-5 space-y-5">
              <FormField
                label={t('profile.field.fullName')}
                name="edit-full-name"
                value={form.full_name}
                onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              />
              <LanguagePicker
                id="edit-language"
                label={t('profile.field.language')}
                value={form.preferred_language}
                onChange={(selected) =>
                  setForm({ ...form, preferred_language: selected })
                }
              />
              <FormField
                label={t('profile.field.dob')}
                name="edit-date-of-birth"
                type="date"
                value={form.date_of_birth}
                onChange={(event) => setForm({ ...form, date_of_birth: event.target.value })}
              />
              <FormField
                label={t('profile.field.caregiverEmail')}
                name="edit-caregiver-email"
                type="email"
                value={form.caregiver_email}
                onChange={(event) => setForm({ ...form, caregiver_email: event.target.value })}
              />
              <FormField
                label={t('profile.field.phone')}
                name="edit-phone"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
              <FormField
                label={t('profile.field.address')}
                name="edit-address"
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
              <FormField
                label={t('profile.field.carePlan')}
                name="edit-care-plan"
                value={form.care_plan}
                onChange={(event) => setForm({ ...form, care_plan: event.target.value })}
              />
              <FormField
                label={t('profile.field.emergencyName')}
                name="edit-emergency-name"
                value={form.emergency_contact_name}
                onChange={(event) =>
                  setForm({ ...form, emergency_contact_name: event.target.value })
                }
              />
              <FormField
                label={t('profile.field.emergencyPhone')}
                name="edit-emergency-phone"
                value={form.emergency_contact_phone}
                onChange={(event) =>
                  setForm({ ...form, emergency_contact_phone: event.target.value })
                }
              />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button type="button" onClick={saveProfile} disabled={saving}>
                {saving ? t('profile.saving') : t('profile.save')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
                {t('profile.cancel')}
              </Button>
            </div>
          </Card>
        ) : (
          <Card>
            <h2 className="text-2xl font-bold text-slate-900">{t('profile.details.title')}</h2>
            <dl className="mt-5 divide-y divide-sky-100">
              {personalDetails.map(({ label, value, icon: Icon }) => (
                <div key={label} className="flex items-center gap-4 py-4 first:pt-0">
                  <Icon className="size-5 shrink-0 text-teal-700" aria-hidden="true" />
                  <div>
                    <dt className="text-sm text-slate-500">{label}</dt>
                    <dd className="text-lg font-medium text-slate-900">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-slate-500">
              {t('profile.details.preferredLanguage', {
                language: displayLanguageName(storedLanguage ?? code),
              })}
            </p>
          </Card>
        )}

        <div className="space-y-6">
          <Card>
            <h2 className="text-2xl font-bold text-slate-900">{t('profile.care.title')}</h2>
            <div className="mt-5 flex items-start gap-4 rounded-xl bg-sky-50 p-4">
              <span className="rounded-xl bg-white p-3 text-sky-700 shadow-sm">
                <UsersRound className="size-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-lg font-semibold text-slate-900">{caregiverName}</p>
                <p className="text-base text-slate-600">
                  {t('profile.care.primary', { relation: caregiverRelation })}
                </p>
                {caregiverEmail ? (
                  <a
                    href={`mailto:${caregiverEmail}`}
                    className="mt-2 inline-flex min-h-11 items-center text-base font-semibold text-teal-700 underline underline-offset-4"
                  >
                    {t('profile.care.contact')}
                  </a>
                ) : (
                  <p className="mt-2 text-base text-slate-600">{t('profile.care.noEmail')}</p>
                )}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
              <p className="text-base font-semibold text-emerald-900">
                {t('profile.care.emergency')}
              </p>
              <p className="mt-1 text-lg text-emerald-900">
                {caregiverName} · {caregiverRelation}
              </p>
              {emergencyPhone ? (
                <a
                  href={`tel:${emergencyPhone.replace(/[^+\d]/g, '')}`}
                  className="mt-1 inline-flex min-h-11 items-center gap-2 text-base font-semibold text-emerald-800 underline underline-offset-4"
                >
                  <Phone className="size-5" aria-hidden="true" />
                  {emergencyPhone}
                </a>
              ) : (
                <p className="mt-1 text-base text-emerald-900">{t('profile.care.noPhone')}</p>
              )}
            </div>
          </Card>

          <Card>
            <h2 className="text-2xl font-bold text-slate-900">{t('profile.comfort.title')}</h2>
            <p className="mt-1 text-base text-slate-600">{t('profile.comfort.description')}</p>
            <div className="mt-5 space-y-1">
              {preferenceOptions.map((option) => (
                <label
                  key={option.key}
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-xl py-3"
                >
                  <span>
                    <span className="block text-lg font-semibold text-slate-900">
                      {t(option.labelKey)}
                    </span>
                    <span className="block text-sm text-slate-600">{t(option.hintKey)}</span>
                  </span>
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={preferences[option.key]}
                    onChange={() => toggle(option.key)}
                  />
                  <span
                    aria-hidden="true"
                    className="relative h-8 w-14 shrink-0 rounded-full bg-slate-300 transition-colors peer-checked:bg-teal-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-600 after:absolute after:start-1 after:top-1 after:size-6 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-6 rtl:peer-checked:after:-translate-x-6"
                  />
                </label>
              ))}
            </div>
            <p className="mt-4 text-sm text-slate-500">{t('profile.comfort.note')}</p>
          </Card>
        </div>
      </div>
    </>
  )
}
