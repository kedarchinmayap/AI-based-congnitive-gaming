/** Accessible shared frame: instructions -> playing -> results. */
import { Clock, Mic, MicOff, Play, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  dispatchCommand,
  getRecognitionMode,
  hasCommandConsent,
  parseCommand,
  setCommandConsent,
  setRecognitionMode,
  toRecognitionLanguage,
  useOnDeviceRecognition,
  useSpeechRecognition,
  type GameCommandAdapter,
  type RecognitionFailure,
  type RecognitionMode,
} from '../../commands'
import type { Game } from '../../data/sampleData'
import { useI18n, type TranslationKey } from '../../i18n'
import { useVoice } from '../../voice'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { PageHeader } from '../ui/PageHeader'
import { ProgressBar } from '../ui/ProgressBar'
import { buttonClassName } from '../ui/buttonStyles'
import { toneBackgroundClasses } from '../ui/tones'
import type { Difficulty, FeedbackKind, GameController } from './types'

const micErrorKeys: Record<RecognitionFailure, TranslationKey> = {
  denied: 'commands.error.denied',
  'service-blocked': 'commands.error.serviceBlocked',
  audio: 'commands.error.audio',
  language: 'commands.error.language',
  'service-unavailable': 'commands.error.serviceUnavailable',
  network: 'commands.error.network',
  unknown: 'commands.error.unknown',
}

const difficultyLabels: Record<Difficulty, TranslationKey> = {
  easy: 'difficulty.api.easy',
  medium: 'difficulty.api.medium',
  hard: 'difficulty.api.hard',
}

const feedbackClasses: Record<FeedbackKind, string> = {
  idle: 'border-sky-100 bg-sky-50 text-sky-900',
  correct: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  incorrect: 'border-amber-200 bg-amber-50 text-amber-900',
  hint: 'border-violet-200 bg-violet-50 text-violet-900',
  info: 'border-sky-100 bg-sky-50 text-sky-900',
}

interface GameShellProps {
  game: Game
  controller: GameController
  children?: ReactNode
  progress?: number
  extraInstructions?: ReactNode
  /** Plain-text version of the game-specific instructions, spoken on request. */
  spokenInstructions?: string
  /** Spoken answers and actions for this game. */
  commandAdapter?: GameCommandAdapter | null
  onEarlyFinish?: () => void
}

export function GameShell({
  game,
  controller,
  children,
  progress = 0,
  extraInstructions,
  spokenInstructions,
  commandAdapter,
  onEarlyFinish,
}: GameShellProps) {
  const navigate = useNavigate()
  const { t, elapsed, code, nativeName } = useI18n()
  const {
    supported: voiceSupported,
    enabled: voiceEnabled,
    setEnabled: setVoiceEnabled,
    speak,
    stop,
  } = useVoice()
  const [consentGranted, setConsentGranted] = useState(hasCommandConsent)
  const [showConsent, setShowConsent] = useState(false)
  const [recognitionMode, setMode] = useState<RecognitionMode>(getRecognitionMode)
  const [showOfflineHelp, setShowOfflineHelp] = useState(false)
  const [showOnlineConfirm, setShowOnlineConfirm] = useState(false)
  const recognitionLanguage = toRecognitionLanguage(code)
  const onDevice = useOnDeviceRecognition(
    recognitionLanguage,
    recognitionMode === 'offline',
  )
  const Icon = game.icon
  const { phase, challenge, feedback } = controller
  const explanation =
    (challenge?.content as { explanation?: string } | undefined)?.explanation?.trim() || null
  const title = t(game.titleKey)
  const spokenFeedbackRef = useRef('')
  const speakRef = useRef(speak)
  const stopRef = useRef(stop)
  const stopRecognitionRef = useRef<() => void>(() => {})
  const gameMountedRef = useRef(true)
  const offlineCheckRef = useRef(false)

  // Keep the latest callbacks without making the speech effects restart when
  // the voice list loads or the opt-in state changes.
  useEffect(() => {
    speakRef.current = speak
    stopRef.current = stop
  })

  const repeatInstructions = useCallback(() => {
    const parts = [challenge?.title, challenge?.instructions, spokenInstructions]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
    if (parts.length > 0) speakRef.current(parts.join('. '))
  }, [challenge?.instructions, challenge?.title, spokenInstructions])

  const repeatFeedback = useCallback(() => {
    speakRef.current(feedback.message.trim() || t('shell.idle'))
  }, [feedback.message, t])

  const handleTranscript = useCallback(
    (transcript: string) => {
      dispatchCommand(parseCommand(transcript), controller, commandAdapter, {
        t,
        speak: (text) => speakRef.current(text),
        stopListening: () => stopRecognitionRef.current(),
        repeatInstructions,
        repeatFeedback,
      })
    },
    [commandAdapter, controller, repeatFeedback, repeatInstructions, t],
  )

  const recognition = useSpeechRecognition({
    lang: recognitionLanguage,
    onResult: handleTranscript,
    processLocally: recognitionMode === 'offline',
  })
  const stopRecognition = recognition.stop

  useEffect(() => {
    stopRecognitionRef.current = stopRecognition
  }, [stopRecognition])

  // Speak instructions only while the patient is on the instruction screen.
  // Enabling voice there reads the current activity immediately.
  useEffect(() => {
    if (!voiceEnabled) {
      stopRef.current()
      return
    }
    if (phase !== 'instructions' || !challenge) {
      if (phase === 'paused' || phase === 'loading' || phase === 'error') stopRef.current()
      return
    }
    const parts = [challenge.title, challenge.instructions, spokenInstructions].filter(
      (part): part is string => Boolean(part?.trim()),
    )
    speakRef.current(parts.join('. '))
  }, [voiceEnabled, phase, challenge, spokenInstructions])

  // Read each new feedback message once. This covers hints, correct/incorrect
  // feedback and the saved/not-saved result without changing game logic.
  useEffect(() => {
    if (!voiceEnabled) {
      spokenFeedbackRef.current = ''
      return
    }
    const message = feedback.message.trim()
    if (!message) {
      spokenFeedbackRef.current = ''
      return
    }
    if (message === spokenFeedbackRef.current) return
    spokenFeedbackRef.current = message
    speakRef.current(message)
  }, [voiceEnabled, feedback.message])

  // The microphone is only needed while an activity is being played.
  useEffect(() => {
    if (
      phase === 'paused' ||
      phase === 'loading' ||
      phase === 'error' ||
      phase === 'results'
    ) {
      stopRecognition()
    }
  }, [phase, stopRecognition])

  // Leaving the activity must not leave a voice or microphone running.
  useEffect(() => {
    gameMountedRef.current = true
    return () => {
      gameMountedRef.current = false
      stopRef.current()
      stopRecognitionRef.current()
    }
  }, [])

  const beginRecognition = async () => {
    if (recognitionMode === 'online') {
      recognition.start({ processLocally: false })
      return
    }

    if (!onDevice.supported) {
      setShowOfflineHelp(true)
      return
    }

    if (offlineCheckRef.current) return
    offlineCheckRef.current = true
    try {
      const status = await onDevice.refresh()
      if (!gameMountedRef.current) return
      if (status === 'available') {
        setShowOfflineHelp(false)
        recognition.start({ processLocally: true })
      } else {
        // Never fall back to the browser service silently.
        setShowOfflineHelp(true)
      }
    } finally {
      offlineCheckRef.current = false
    }
  }

  const startListening = () => {
    if (!recognition.supported) return
    if (!consentGranted) {
      setShowConsent(true)
      return
    }
    void beginRecognition()
  }

  const allowMicrophone = () => {
    setCommandConsent(true)
    setConsentGranted(true)
    setShowConsent(false)
    void beginRecognition()
  }

  const chooseOnlineRecognition = () => {
    setShowOfflineHelp(false)
    setShowOnlineConfirm(true)
  }

  const allowOnlineRecognition = () => {
    setRecognitionMode('online')
    setMode('online')
    setShowOnlineConfirm(false)
    recognition.start({ processLocally: false })
  }

  const refreshLanguagePack = () => {
    void onDevice.refresh()
  }

  const downloadLanguagePack = () => {
    void onDevice.install()
  }

  const offlineStatusMessage = () => {
    switch (onDevice.status) {
      case 'checking':
        return t('commands.offline.checking')
      case 'available':
        return t('commands.offline.ready', { language: nativeName })
      case 'downloadable':
        return t('commands.offline.downloadable', { language: nativeName })
      case 'downloading':
        return t('commands.offline.downloading', { language: nativeName })
      case 'unavailable':
        return t('commands.offline.unavailable', { language: nativeName })
      case 'unsupported':
        return t('commands.offline.unsupported')
    }
  }

  const backToGames = () => {
    controller.quit()
    navigate('/games')
  }

  return (
    <>
      <PageHeader
        eyebrow={t(game.categoryKey)}
        title={title}
        description={t('shell.description')}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-100 pb-5">
          <div className="flex items-center gap-3">
            <span className={`rounded-xl p-3 ${toneBackgroundClasses[game.tone]}`}>
              <Icon className="size-7" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-bold text-slate-900">
                {t('shell.level', { level: t(difficultyLabels[controller.difficulty]) })}
              </p>
              {controller.sourceLabel && (
                <p className="text-sm text-slate-500">{controller.sourceLabel}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {recognition.supported && (
              <button
                type="button"
                aria-pressed={recognition.listening}
                aria-label={
                  recognition.listening ? t('commands.stop') : t('commands.start')
                }
                onClick={recognition.listening ? recognition.stop : startListening}
                className={buttonClassName(
                  recognition.listening ? 'primary' : 'secondary',
                  'small',
                )}
              >
                {recognition.listening ? (
                  <MicOff className="size-5" aria-hidden="true" />
                ) : (
                  <Mic className="size-5" aria-hidden="true" />
                )}
                <span>
                  {recognition.listening ? t('commands.listening') : t('commands.toggle')}
                </span>
              </button>
            )}
            {voiceSupported && (
              <button
                type="button"
                aria-pressed={voiceEnabled}
                aria-label={
                  voiceEnabled ? t('shell.voice.disable') : t('shell.voice.enable')
                }
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                className={buttonClassName(voiceEnabled ? 'secondary' : 'ghost', 'small')}
              >
                {voiceEnabled ? (
                  <Volume2 className="size-5" aria-hidden="true" />
                ) : (
                  <VolumeX className="size-5" aria-hidden="true" />
                )}
                <span>{t('shell.voice.toggle')}</span>
              </button>
            )}
            {phase !== 'instructions' && phase !== 'loading' && phase !== 'error' && (
              <p className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-4 py-2 text-base font-medium text-sky-900">
                <Clock className="size-5" aria-hidden="true" />
                {t('shell.time', { time: elapsed(controller.elapsedSeconds) })}
              </p>
            )}
          </div>
        </div>

        {showConsent && !consentGranted && (
          <div
            role="dialog"
            aria-labelledby="command-consent-title"
            className="mt-5 rounded-2xl border-2 border-sky-200 bg-sky-50 p-5"
          >
            <h2 id="command-consent-title" className="text-xl font-bold text-slate-900">
              {t('commands.consent.title')}
            </h2>
            <p className="mt-2 text-base text-slate-700">{t('commands.consent.body')}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {recognitionMode === 'offline'
                ? t('commands.consent.privacyOffline')
                : t('commands.consent.privacy')}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button size="small" onClick={allowMicrophone}>
                {t('commands.consent.allow')}
              </Button>
              <Button
                size="small"
                variant="secondary"
                onClick={() => setShowConsent(false)}
              >
                {t('commands.consent.cancel')}
              </Button>
            </div>
          </div>
        )}

        {showOfflineHelp && recognitionMode === 'offline' && (
          <div
            role="dialog"
            aria-labelledby="offline-recognition-title"
            className="mt-5 rounded-2xl border-2 border-sky-200 bg-sky-50 p-5"
          >
            <h2 id="offline-recognition-title" className="text-xl font-bold text-slate-900">
              {t('commands.offline.title')}
            </h2>
            <p className="mt-2 text-base text-slate-700">{offlineStatusMessage()}</p>

            {onDevice.status === 'downloadable' && (
              <div className="mt-4">
                <Button
                  size="small"
                  onClick={downloadLanguagePack}
                  disabled={onDevice.installing}
                >
                  {t('commands.offline.download')}
                </Button>
              </div>
            )}

            {onDevice.status === 'downloading' && (
              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  size="small"
                  onClick={downloadLanguagePack}
                  disabled={onDevice.installing}
                >
                  {t('commands.offline.finishDownload')}
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={refreshLanguagePack}
                  disabled={onDevice.installing}
                >
                  {t('commands.offline.checkAgain')}
                </Button>
              </div>
            )}

            {onDevice.status === 'available' && (
              <div className="mt-4">
                <Button
                  size="small"
                  onClick={() => {
                    setShowOfflineHelp(false)
                    recognition.start({ processLocally: true })
                  }}
                >
                  {t('commands.offline.start')}
                </Button>
              </div>
            )}

            {onDevice.installing && (
              <p role="status" className="mt-3 text-sm text-slate-600">
                {t('commands.offline.downloading', { language: nativeName })}
              </p>
            )}

            {onDevice.installFailed && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                {t('commands.offline.installFailed')}
              </p>
            )}

            {(onDevice.status === 'unavailable' || onDevice.status === 'unsupported') && (
              <div className="mt-4 rounded-xl border border-sky-200 bg-white p-4">
                <p className="text-sm leading-relaxed text-slate-600">
                  {t('commands.offline.useOnlineNote')}
                </p>
                <div className="mt-3">
                  <Button size="small" variant="secondary" onClick={chooseOnlineRecognition}>
                    {t('commands.offline.useOnline')}
                  </Button>
                </div>
              </div>
            )}

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t('commands.offline.localProcessing')}
            </p>

            <div className="mt-4">
              <Button
                size="small"
                variant="ghost"
                onClick={() => setShowOfflineHelp(false)}
              >
                {t('commands.offline.close')}
              </Button>
            </div>
          </div>
        )}

        {showOnlineConfirm && (
          <div
            role="dialog"
            aria-labelledby="online-recognition-title"
            className="mt-5 rounded-2xl border-2 border-amber-200 bg-amber-50 p-5"
          >
            <h2 id="online-recognition-title" className="text-xl font-bold text-slate-900">
              {t('commands.onlineConfirm.title')}
            </h2>
            <p className="mt-2 text-base text-slate-700">
              {t('commands.onlineConfirm.note')}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button size="small" onClick={allowOnlineRecognition}>
                {t('commands.onlineConfirm.allow')}
              </Button>
              <Button
                size="small"
                variant="secondary"
                onClick={() => setShowOnlineConfirm(false)}
              >
                {t('commands.consent.cancel')}
              </Button>
            </div>
          </div>
        )}

        {recognition.error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-base text-amber-900"
          >
            <p>{t(micErrorKeys[recognition.error])}</p>
            <button
              type="button"
              onClick={() => {
                recognition.clearError()
                recognition.start()
              }}
              className={buttonClassName('secondary', 'small')}
            >
              {t('commands.retry')}
            </button>
          </div>
        )}

        {recognition.listening && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-base text-teal-900"
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <span
                className="size-2.5 animate-pulse rounded-full bg-teal-600"
                aria-hidden="true"
              />
              {t('commands.listening')}
            </span>
            <span className="text-teal-900/80">
              {recognition.interim
                ? recognition.interim
                : recognition.lastTranscript
                  ? t('commands.heard', { text: recognition.lastTranscript })
                  : t('commands.listeningHint')}
            </span>
            <span className="rounded-full bg-white/70 px-3 py-1 text-sm font-medium text-teal-900">
              {recognitionMode === 'offline'
                ? t('commands.mode.offline')
                : t('commands.mode.online')}
            </span>
          </div>
        )}

        {recognition.listening && !voiceEnabled && voiceSupported && (
          <p className="mt-2 text-sm text-slate-600">
            {t('commands.voiceOffHint')}{' '}
            <button
              type="button"
              onClick={() => setVoiceEnabled(true)}
              className="font-semibold text-sky-800 underline decoration-2 underline-offset-2 hover:text-sky-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              {t('commands.voiceOn')}
            </button>
          </p>
        )}

        <fieldset
          disabled={phase !== 'instructions'}
          className="mt-5 disabled:opacity-60"
          aria-label={t('shell.levelAria')}
        >
          <legend className="mb-2 text-base font-semibold text-slate-700">
            {t('shell.chooseLevel')}
          </legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(difficultyLabels) as Difficulty[]).map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={controller.difficulty === level}
                onClick={() => controller.setDifficulty(level)}
                className={buttonClassName(
                  controller.difficulty === level ? 'primary' : 'secondary',
                  'small',
                )}
              >
                {t(difficultyLabels[level])}
              </button>
            ))}
          </div>
        </fieldset>

        <p
          role="status"
          aria-live="polite"
          className={`mt-6 min-h-14 rounded-xl border p-4 text-lg font-semibold ${feedbackClasses[feedback.kind]}`}
        >
          {feedback.message || t('shell.idle')}
        </p>

        {controller.error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-900"
          >
            {controller.error}
          </p>
        )}

        {(phase === 'playing' || phase === 'paused') && (
          <div className="mt-6">
            <p className="mb-2 text-base font-semibold text-slate-700">{t('shell.progress')}</p>
            <ProgressBar
              label={t('shell.progressAria', { title })}
              value={progress}
              tone={game.tone}
            />
          </div>
        )}

        <div className="mt-6">
          {phase === 'loading' && (
            <p role="status" className="text-lg text-slate-600">
              {t('shell.preparing')}
            </p>
          )}

          {phase === 'error' && (
            <div className="flex flex-wrap gap-3">
              <Button size="large" onClick={controller.retry}>
                {t('shell.tryAgain')}
              </Button>
              <Button variant="secondary" onClick={backToGames}>
                {t('common.backToGames')}
              </Button>
            </div>
          )}

          {phase === 'instructions' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                {challenge?.title ?? title}
              </h2>
              <p className="mt-3 text-lg leading-relaxed text-slate-700">
                {challenge?.instructions ?? t('shell.instructionsFallback')}
              </p>
              {extraInstructions}
              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  size="large"
                  onClick={controller.start}
                  disabled={controller.busy || !challenge}
                >
                  <Play className="size-5" aria-hidden="true" />
                  {controller.busy ? t('shell.starting') : t('shell.start')}
                </Button>
                <Button variant="secondary" size="large" onClick={backToGames}>
                  {t('common.backToGames')}
                </Button>
              </div>
            </div>
          )}

          {phase === 'playing' && (
            <div aria-label={t('shell.activityAria', { title })}>
              {children}
              <div className="mt-7 flex flex-wrap gap-3 border-t border-sky-100 pt-6">
                <Button variant="secondary" onClick={controller.pause}>
                  {t('shell.pause')}
                </Button>
                {onEarlyFinish && (
                  <Button variant="ghost" onClick={onEarlyFinish}>
                    {t('shell.finishedForNow')}
                  </Button>
                )}
                <Button variant="ghost" onClick={backToGames}>
                  {t('shell.leave')}
                </Button>
              </div>
            </div>
          )}

          {phase === 'paused' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{t('shell.paused.title')}</h2>
              <p className="mt-2 text-lg text-slate-700">{t('shell.paused.text')}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button size="large" onClick={controller.resume}>
                  <Play className="size-5" aria-hidden="true" />
                  {t('shell.resume')}
                </Button>
                <Button variant="secondary" size="large" onClick={backToGames}>
                  {t('common.backToGames')}
                </Button>
              </div>
            </div>
          )}

          {phase === 'results' && (
            <div>
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
                <Trophy className="mt-0.5 size-7 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <p className="text-lg font-semibold text-emerald-900">{t('shell.score.title')}</p>
                  <p className="text-4xl font-bold text-emerald-900">{controller.score ?? 0}</p>
                  <p className="mt-1 text-sm text-emerald-900/80">
                    {controller.error ? t('session.notSaved') : t('shell.score.saved')}
                  </p>
                  {explanation && (
                    <p className="mt-3 rounded-xl bg-white/70 p-3 text-base text-emerald-900/90">
                      {explanation}
                    </p>
                  )}
                </div>
              </div>

              <dl className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-sky-50 p-4">
                  <dt className="text-sm text-slate-600">{t('shell.results.attempts')}</dt>
                  <dd className="text-xl font-bold text-slate-900">{controller.metrics.attempts}</dd>
                </div>
                <div className="rounded-xl bg-sky-50 p-4">
                  <dt className="text-sm text-slate-600">{t('shell.results.correct')}</dt>
                  <dd className="text-xl font-bold text-slate-900">{controller.metrics.correct}</dd>
                </div>
                <div className="rounded-xl bg-sky-50 p-4">
                  <dt className="text-sm text-slate-600">{t('shell.results.time')}</dt>
                  <dd className="text-xl font-bold text-slate-900">
                    {elapsed(controller.elapsedSeconds)}
                  </dd>
                </div>
              </dl>

              <div className="mt-7 flex flex-wrap gap-3">
                <Button size="large" onClick={controller.restart}>
                  <Sparkles className="size-5" aria-hidden="true" />
                  {t('shell.playAgain')}
                </Button>
                <Button variant="secondary" size="large" onClick={backToGames}>
                  {t('shell.chooseAnother')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    </>
  )
}
