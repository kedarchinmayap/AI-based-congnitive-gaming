/** Language preferences stored through the existing profile API. */
import { Mic, Settings2, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getRecognitionMode,
  hasCommandConsent,
  isRecognitionSupported,
  setCommandConsent,
  setRecognitionMode,
  toRecognitionLanguage,
  useOnDeviceRecognition,
  type RecognitionMode,
} from '../commands'
import { Button } from '../components/ui/Button'
import { buttonClassName } from '../components/ui/buttonStyles'
import { Card } from '../components/ui/Card'
import { LanguagePicker } from '../components/ui/LanguagePicker'
import { PageHeader } from '../components/ui/PageHeader'
import { useAuth } from '../context/useAuth'
import {
  displayLanguageName,
  resolveLocale,
  useI18n,
  type LocaleCode,
  type TranslationKey,
} from '../i18n'
import { updateProfile } from '../lib/api'
import { useVoice } from '../voice'

const recognitionModeOptions: Array<{
  mode: RecognitionMode
  label: TranslationKey
  help: TranslationKey
}> = [
  {
    mode: 'offline',
    label: 'commands.settings.mode.offline',
    help: 'commands.settings.mode.offlineHelp',
  },
  {
    mode: 'online',
    label: 'commands.settings.mode.online',
    help: 'commands.settings.mode.onlineHelp',
  },
]

export function SettingsPage() {
  const { t, code, nativeName, setLocale } = useI18n()
  const { session, updateSession, reportError } = useAuth()
  const {
    supported: voiceSupported,
    enabled: voiceEnabled,
    setEnabled: setVoiceEnabled,
    speak,
  } = useVoice()
  const [commandSupported] = useState(() => isRecognitionSupported())
  const [commandConsent, setConsentState] = useState(hasCommandConsent)
  const [recognitionMode, setMode] = useState<RecognitionMode>(getRecognitionMode)
  const storedLanguage = session?.profile.preferred_language ?? code
  // A null draft means "follow the session"; LocaleProvider restores it after
  // login and session refresh, so no local storage is involved.
  const [draft, setDraft] = useState<LocaleCode | null>(null)
  const selected = draft ?? resolveLocale(storedLanguage)
  const selectedLanguageName = displayLanguageName(selected)
  const onDevice = useOnDeviceRecognition(
    toRecognitionLanguage(selected),
    recognitionMode === 'offline',
  )
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const chooseRecognitionMode = (mode: RecognitionMode) => {
    setRecognitionMode(mode)
    setMode(mode)
  }

  const offlineStatusMessage = () => {
    switch (onDevice.status) {
      case 'checking':
        return t('commands.settings.offline.checking', { language: selectedLanguageName })
      case 'available':
        return t('commands.settings.offline.available', { language: selectedLanguageName })
      case 'downloadable':
        return t('commands.settings.offline.downloadable', { language: selectedLanguageName })
      case 'downloading':
        return t('commands.settings.offline.downloading', { language: selectedLanguageName })
      case 'unavailable':
        return t('commands.settings.offline.unavailable', { language: selectedLanguageName })
      case 'unsupported':
        return t('commands.settings.offline.unsupported')
    }
  }

  async function saveLanguage() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateProfile({ preferred_language: selected })
      setLocale(selected)
      if (session) updateSession({ ...session, profile: updated })
      setDraft(null)
      setNotice(t('settings.language.saved'))
    } catch (cause: unknown) {
      reportError(cause, setError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('settings.eyebrow')}
        title={t('settings.title')}
        description={t('settings.description')}
        action={
          <Link to="/profile" className={buttonClassName('secondary')}>
            {t('settings.backProfile')}
          </Link>
        }
      />

      {notice && (
        <p
          role="status"
          className="mb-6 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-base font-medium text-emerald-900"
        >
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-base font-medium text-red-700">
          {error}
        </p>
      )}

      <Card className="max-w-2xl">
        <div className="flex items-start gap-4">
          <span className="rounded-xl bg-sky-50 p-3 text-sky-700">
            <Settings2 className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t('settings.language.title')}</h2>
            <p className="mt-1 text-base text-slate-600">{t('settings.language.help')}</p>
          </div>
        </div>

        <div className="mt-6 max-w-md">
          <LanguagePicker
            id="settings-language"
            label={t('settings.language.title')}
            hint={t('settings.language.fallbackNotice')}
            value={selected}
            onChange={setDraft}
          />
        </div>

        <p className="mt-5 text-base text-slate-700">
          {t('settings.language.current', { language: nativeName })}
        </p>
        <p className="mt-2 text-sm text-slate-500">{t('settings.note')}</p>

        <div className="mt-6">
          <Button type="button" onClick={saveLanguage} disabled={saving}>
            {saving ? t('profile.saving') : t('common.save')}
          </Button>
        </div>
      </Card>

      <Card className="mt-6 max-w-2xl">
        <div className="flex items-start gap-4">
          <span className="rounded-xl bg-sky-50 p-3 text-sky-700">
            <Volume2 className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t('settings.voice.title')}</h2>
            <p className="mt-1 text-base text-slate-600">{t('settings.voice.help')}</p>
          </div>
        </div>

        {voiceSupported ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={voiceEnabled}
              onClick={() => setVoiceEnabled(!voiceEnabled)}
              className="inline-flex min-h-12 items-center gap-3 rounded-xl border-2 border-sky-200 bg-white px-4 text-lg font-semibold text-sky-900 hover:border-sky-300 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <span
                aria-hidden="true"
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  voiceEnabled ? 'bg-teal-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-1 size-5 rounded-full bg-white transition-[inset-inline-start] ${
                    voiceEnabled ? 'start-6' : 'start-1'
                  }`}
                />
              </span>
              <span>{t('settings.voice.enabled')}</span>
              <span className="text-sm font-medium text-slate-500">
                {voiceEnabled ? t('settings.voice.on') : t('settings.voice.off')}
              </span>
            </button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => speak(t('settings.voice.testText'))}
              disabled={!voiceEnabled}
            >
              {t('settings.voice.test')}
            </Button>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-4 text-base text-slate-700">
            {t('settings.voice.unsupported')}
          </p>
        )}
      </Card>

      <Card className="mt-6 max-w-2xl">
        <div className="flex items-start gap-4">
          <span className="rounded-xl bg-sky-50 p-3 text-sky-700">
            <Mic className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t('commands.settings.title')}</h2>
            <p className="mt-1 text-base text-slate-600">{t('commands.settings.help')}</p>
          </div>
        </div>

        {commandSupported ? (
          <>
            <div className="mt-6">
              <button
                type="button"
                role="switch"
                aria-checked={commandConsent}
                onClick={() => {
                  const next = !commandConsent
                  setCommandConsent(next)
                  setConsentState(next)
                }}
                className="inline-flex min-h-12 items-center gap-3 rounded-xl border-2 border-sky-200 bg-white px-4 text-lg font-semibold text-sky-900 hover:border-sky-300 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
              >
                <span
                  aria-hidden="true"
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    commandConsent ? 'bg-teal-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 size-5 rounded-full bg-white transition-[inset-inline-start] ${
                      commandConsent ? 'start-6' : 'start-1'
                    }`}
                  />
                </span>
                <span>{t('commands.settings.allow')}</span>
                <span className="text-sm font-medium text-slate-500">
                  {commandConsent ? t('settings.voice.on') : t('settings.voice.off')}
                </span>
              </button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              {t('commands.settings.privacy')}
            </p>
            <p className="mt-2 text-sm text-slate-500">{t('commands.settings.note')}</p>

            <div className="mt-8 border-t border-sky-100 pt-6">
              <fieldset>
                <legend className="text-lg font-bold text-slate-900">
                  {t('commands.settings.mode.title')}
                </legend>
                <p className="mt-1 text-sm text-slate-600">
                  {t('commands.settings.mode.help')}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {recognitionModeOptions.map((option) => (
                    <label
                      key={option.mode}
                      className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-sky-200 bg-white p-4 text-base text-slate-800 hover:border-sky-300 hover:bg-sky-50"
                    >
                      <input
                        type="radio"
                        name="recognition-mode"
                        value={option.mode}
                        checked={recognitionMode === option.mode}
                        onChange={() => chooseRecognitionMode(option.mode)}
                        className="mt-1 size-5 accent-teal-700"
                      />
                      <span>
                        <span className="block font-semibold text-slate-900">
                          {t(option.label)}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-slate-600">
                          {t(option.help)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {recognitionMode === 'offline' ? (
                <div
                  aria-live="polite"
                  className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-4"
                >
                  <p className="text-base text-slate-700">{offlineStatusMessage()}</p>

                  {onDevice.status === 'downloadable' && (
                    <div className="mt-3">
                      <Button
                        size="small"
                        onClick={() => void onDevice.install()}
                        disabled={onDevice.installing}
                      >
                        {t('commands.settings.offline.download')}
                      </Button>
                    </div>
                  )}

                  {onDevice.status === 'downloading' && (
                    <div className="mt-3 flex flex-wrap gap-3">
                      <Button
                        size="small"
                        onClick={() => void onDevice.install()}
                        disabled={onDevice.installing}
                      >
                        {t('commands.settings.offline.finishDownload')}
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        onClick={() => void onDevice.refresh()}
                        disabled={onDevice.installing}
                      >
                        {t('commands.settings.offline.checkAgain')}
                      </Button>
                    </div>
                  )}

                  {onDevice.installing && (
                    <p role="status" className="mt-3 text-sm text-slate-600">
                      {t('commands.settings.offline.downloading', {
                        language: selectedLanguageName,
                      })}
                    </p>
                  )}

                  {onDevice.installFailed && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                    >
                      {t('commands.settings.offline.installFailed')}
                    </p>
                  )}

                  {(onDevice.status === 'unavailable' ||
                    onDevice.status === 'unsupported') && (
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      {t('commands.settings.offline.useOnlineHint')}
                    </p>
                  )}

                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {t('commands.settings.offline.localOnly')}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">
                    {t('commands.settings.mode.noAutoFallback')}
                  </p>
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm leading-relaxed text-slate-700">
                  {t('commands.settings.onlinePrivacy')}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-4 text-base text-slate-700">
            {t('commands.settings.unsupported')}
          </p>
        )}
      </Card>
    </>
  )
}
