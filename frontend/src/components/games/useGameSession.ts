/** Shared lifecycle for every game: content, session, clock and completion. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../../i18n'
import {
  completeSessionWithMetrics,
  errorMessage,
  getGameChallenge,
  getGameRecommendations,
  startSession,
  type ChallengeResponse,
  type GameMetrics,
  type SessionResponse,
} from '../../lib/api'
import { calculateLocalScore, difficultyFromRecommendation } from './engine'
import type {
  Feedback,
  Difficulty,
  FeedbackKind,
  GameController,
  GamePhase,
  UseGameSessionOptions,
} from './types'

const emptyMetrics: GameMetrics = {
  attempts: 0,
  correct: 0,
  incorrect: 0,
  completed: false,
  hint_used: false,
}

const idleFeedback: Feedback = { kind: 'idle', message: '' }

export function useGameSession({
  gameType,
  gameName,
  fallbackDifficulty,
  language,
  recommendedDifficulty,
}: UseGameSessionOptions): GameController {
  const { t } = useI18n()
  const [phase, setPhase] = useState<GamePhase>('loading')
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null)
  const [contentVersion, setContentVersion] = useState(0)
  const [session, setSession] = useState<SessionResponse | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(idleFeedback)
  const [score, setScore] = useState<number | null>(null)
  const [metrics, setMetrics] = useState<GameMetrics>(emptyMetrics)
  const [difficulty, setDifficultyState] = useState(
    difficultyFromRecommendation(recommendedDifficulty, fallbackDifficulty, gameType),
  )
  const difficultyRef = useRef(difficulty)
  const [recommendationsReady, setRecommendationsReady] = useState(recommendedDifficulty !== undefined)
  const [loadToken, setLoadToken] = useState(0)
  const [busy, setBusy] = useState(false)

  const mountedRef = useRef(true)
  const gameTypeRef = useRef(gameType)

  useEffect(() => {
    gameTypeRef.current = gameType
  }, [gameType])

  useEffect(() => {
    difficultyRef.current = difficulty
  }, [difficulty])

  const metricsRef = useRef<GameMetrics>(emptyMetrics)
  const startedAtRef = useRef<number | null>(null)
  const accumulatedRef = useRef(0)
  const sessionRef = useRef<SessionResponse | null>(null)
  const startingRef = useRef(false)
  const completingRef = useRef(false)
  const loadedTokenRef = useRef<number | null>(null)
  const challengeRequestRef = useRef(0)
  const recommendationsRequestedRef = useRef<string | null>(null)
  const avoidRef = useRef<string[]>([])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Recommendations choose the starting difficulty; they are requested once
  // per game type, which also makes StrictMode's double effects harmless.
  useEffect(() => {
    if (recommendedDifficulty !== undefined) return
    if (recommendationsRequestedRef.current === gameType) return
    recommendationsRequestedRef.current = gameType
    getGameRecommendations()
      .then((recommendations) => {
        if (!mountedRef.current || gameTypeRef.current !== gameType) return
        setDifficultyState(difficultyFromRecommendation(recommendations, fallbackDifficulty, gameType))
        setRecommendationsReady(true)
      })
      .catch(() => {
        // No recommendations yet: the catalogue difficulty is a safe default.
        if (!mountedRef.current || gameTypeRef.current !== gameType) return
        setRecommendationsReady(true)
      })
  }, [gameType, fallbackDifficulty, recommendedDifficulty])

  // Challenge content is loaded (or refreshed) whenever the difficulty or
  // the load token changes. The token guard prevents duplicate StrictMode
  // requests while still allowing Retry and Play again.
  useEffect(() => {
    if (!recommendationsReady || loadedTokenRef.current === loadToken) return
    loadedTokenRef.current = loadToken
    const requestId = ++challengeRequestRef.current
    setPhase('loading')
    setError(null)
    setFeedback(idleFeedback)
    setChallenge(null)
    setSession(null)
    setScore(null)
    setBusy(false)
    sessionRef.current = null
    startingRef.current = false
    completingRef.current = false
    metricsRef.current = emptyMetrics
    setMetrics(emptyMetrics)
    startedAtRef.current = null
    accumulatedRef.current = 0
    setElapsedSeconds(0)

    const avoid = avoidRef.current.length > 0 ? [...avoidRef.current] : undefined
    getGameChallenge({ game_type: gameType, difficulty, language, avoid })
      .then((result) => {
        if (!mountedRef.current || challengeRequestRef.current !== requestId) return
        setChallenge(result)
        setContentVersion((version) => version + 1)
        avoidRef.current = [...avoidRef.current, result.content_key].slice(-3)
        setPhase('instructions')
      })
      .catch((cause: unknown) => {
        if (!mountedRef.current || challengeRequestRef.current !== requestId) return
        setError(errorMessage(cause))
        setPhase('error')
      })
  }, [recommendationsReady, loadToken, gameType, difficulty, language])

  // Informational elapsed time only; there is no countdown or pressure.
  useEffect(() => {
    if (phase !== 'playing' || startedAtRef.current === null) return
    const tick = () => {
      if (startedAtRef.current === null) return
      const total = accumulatedRef.current + (Date.now() - startedAtRef.current)
      setElapsedSeconds(Math.max(0, Math.floor(total / 1000)))
    }
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [phase])

  const notify = useCallback((message: string, kind: FeedbackKind = 'info') => {
    setFeedback({ kind, message })
  }, [])

  const applyMetrics = useCallback((next: GameMetrics) => {
    metricsRef.current = next
    setMetrics(next)
  }, [])

  const recordAttempt = useCallback(
    (correct: boolean) => {
      const current = metricsRef.current
      applyMetrics({
        ...current,
        attempts: current.attempts + 1,
        correct: current.correct + (correct ? 1 : 0),
        incorrect: current.incorrect + (correct ? 0 : 1),
      })
    },
    [applyMetrics],
  )

  const useHint = useCallback(() => {
    applyMetrics({ ...metricsRef.current, hint_used: true })
  }, [applyMetrics])

  const currentDuration = useCallback(
    () =>
      Math.max(
        0,
        Math.floor(
          (accumulatedRef.current +
            (startedAtRef.current === null ? 0 : Date.now() - startedAtRef.current)) /
            1000,
        ),
      ),
    [],
  )

  const start = useCallback(() => {
    if (phase !== 'instructions' || !challenge || startingRef.current || sessionRef.current) return
    startingRef.current = true
    setBusy(true)
    setError(null)
    startSession(challenge.game_type, gameName, challenge.difficulty)
      .then((created) => {
        if (!mountedRef.current) return
        sessionRef.current = created
        setSession(created)
        startingRef.current = false
        setBusy(false)
        startedAtRef.current = Date.now()
        accumulatedRef.current = 0
        setElapsedSeconds(0)
        applyMetrics(emptyMetrics)
        setFeedback({ kind: 'info', message: t('session.begin') })
        setPhase('playing')
      })
      .catch((cause: unknown) => {
        if (!mountedRef.current) return
        startingRef.current = false
        setBusy(false)
        setError(errorMessage(cause))
      })
  }, [applyMetrics, challenge, gameName, phase, t])

  const pause = useCallback(() => {
    if (phase !== 'playing' || startedAtRef.current === null) return
    accumulatedRef.current += Date.now() - startedAtRef.current
    startedAtRef.current = null
    setPhase('paused')
  }, [phase])

  const resume = useCallback(() => {
    if (phase !== 'paused') return
    startedAtRef.current = Date.now()
    setPhase('playing')
  }, [phase])

  const finish = useCallback(
    (overrides?: Partial<GameMetrics>) => {
      if (completingRef.current || (phase !== 'playing' && phase !== 'paused')) return
      completingRef.current = true
      const finalMetrics: GameMetrics = {
        ...metricsRef.current,
        ...overrides,
        completed: overrides?.completed ?? true,
      }
      applyMetrics(finalMetrics)
      // The API records whole seconds and requires at least one; a very quick
      // but genuine completion is still a one-second session.
      const durationSeconds = Math.max(1, currentDuration())
      setElapsedSeconds(durationSeconds)
      const localScore = calculateLocalScore(finalMetrics, durationSeconds, challenge?.game_type)
      setScore(localScore)

      const activeSession = sessionRef.current
      const persist = activeSession
        ? completeSessionWithMetrics(
            activeSession.id,
            localScore,
            durationSeconds,
            finalMetrics,
            challenge?.content_key,
          )
        : Promise.reject(new Error(t('session.noActive')))

      persist
        .then((persisted) => {
          if (!mountedRef.current) return
          setScore(persisted.score ?? localScore)
          setError(null)
          setFeedback({ kind: 'correct', message: t('session.saved') })
          setPhase('results')
        })
        .catch((cause: unknown) => {
          if (!mountedRef.current) return
          setError(errorMessage(cause))
          setFeedback({
            kind: 'info',
            message: t('session.notSaved'),
          })
          setPhase('results')
        })
    },
    [applyMetrics, challenge?.content_key, challenge?.game_type, currentDuration, phase, t],
  )

  const quit = useCallback(() => {
    sessionRef.current = null
    setSession(null)
    startingRef.current = false
    completingRef.current = false
    setBusy(false)
    startedAtRef.current = null
    accumulatedRef.current = 0
    setElapsedSeconds(0)
    applyMetrics(emptyMetrics)
    setFeedback(idleFeedback)
    setPhase('instructions')
  }, [applyMetrics])

  const restart = useCallback(() => {
    sessionRef.current = null
    setSession(null)
    setLoadToken((token) => token + 1)
  }, [])

  const retry = useCallback(() => {
    setLoadToken((token) => token + 1)
  }, [])

  const setDifficulty = useCallback((next: Difficulty) => {
    if (difficultyRef.current === next) return
    difficultyRef.current = next
    setDifficultyState(next)
    setLoadToken((token) => token + 1)
  }, [])

  const sourceLabel = useMemo(() => {
    if (!challenge) return null
    return challenge.source === 'llm' ? t('source.llm') : t('source.fallback')
  }, [challenge, t])

  return {
    phase,
    challenge,
    contentVersion,
    session,
    elapsedSeconds,
    paused: phase === 'paused',
    busy,
    error,
    feedback,
    score,
    metrics,
    difficulty,
    sourceLabel,
    setDifficulty,
    start,
    pause,
    resume,
    finish,
    quit,
    restart,
    retry,
    notify,
    recordAttempt,
    useHint,
  }
}
