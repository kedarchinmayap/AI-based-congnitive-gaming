import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  checkHealth,
  completeSession,
  completeSessionWithMetrics,
  errorMessage,
  getDashboard,
  getGameChallenge,
  getGameRecommendations,
  getMe,
  getProgress,
  getProfile,
  listSessions,
  loginPatient,
  logoutPatient,
  registerPatient,
  startSession,
  updateProfile,
} from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

function mockFetch(response: {
  ok: boolean
  status: number
  body: unknown
}) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status,
    json: async () => response.body,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('checkHealth', () => {
  it('returns the backend health payload on success', async () => {
    const payload = {
      status: 'ok',
      service: 'Dementia AI Cognitive Gaming API',
      version: '0.1.0',
      database: 'connected',
    }
    mockFetch({ ok: true, status: 200, body: payload })

    await expect(checkHealth()).resolves.toEqual(payload)
  })

  it('raises ApiError when the backend responds with an error status', async () => {
    mockFetch({ ok: false, status: 503, body: {} })

    await expect(checkHealth()).rejects.toBeInstanceOf(ApiError)
  })
})

describe('authenticated API client', () => {
  it('sends credentials with every request', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: { user: {}, profile: {} } })

    await getMe()

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/me'),
      expect.objectContaining({ credentials: 'include' }),
    )
  })

  it('posts registration fields as JSON', async () => {
    const fetchMock = mockFetch({ ok: true, status: 201, body: { user: {}, profile: {} } })
    const payload = {
      full_name: 'Eleanor Hayes',
      email: 'eleanor@example.com',
      password: 'a-password',
      date_of_birth: '1948-03-14',
      caregiver_email: 'care@example.com',
    }

    await registerPatient(payload)

    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual(payload)
  })

  it('posts login credentials', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: { user: {}, profile: {} } })

    await loginPatient('eleanor@example.com', 'a-password')

    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      email: 'eleanor@example.com',
      password: 'a-password',
    })
  })

  it('surfaces FastAPI detail messages in ApiError', async () => {
    mockFetch({ ok: false, status: 409, body: { detail: 'An account with this email already exists' } })

    await expect(
      loginPatient('eleanor@example.com', 'bad'),
    ).rejects.toMatchObject({ status: 409, message: 'An account with this email already exists' })
  })

  it('normalises validation error arrays', async () => {
    mockFetch({ ok: false, status: 422, body: { detail: [{ msg: 'Invalid email' }] } })

    await expect(
      registerPatient({ full_name: 'A', email: 'bad', password: 'x' }),
    ).rejects.toMatchObject({ message: 'Invalid email' })
  })

  it('logs out with a POST and no body', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: { message: 'Signed out' } })

    await logoutPatient()

    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
  })

  it('loads profile, dashboard and progress data', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: {} })

    await getProfile()
    await getDashboard()
    await getProgress('3 months')

    const urls = fetchMock.mock.calls.map(([url]) => String(url))
    expect(urls).toContainEqual(expect.stringContaining('/profile'))
    expect(urls).toContainEqual(expect.stringContaining('/dashboard/summary'))
    expect(urls).toContainEqual(expect.stringContaining('/progress/summary?range=3%20months'))
  })

  it('patches profile changes as JSON', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: {} })

    await updateProfile({ full_name: 'Eleanor Hayes', preferred_language: 'Spanish' })

    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual({
      full_name: 'Eleanor Hayes',
      preferred_language: 'Spanish',
    })
  })

  it('starts and completes sessions with the correct payloads', async () => {
    const fetchMock = mockFetch({ ok: true, status: 201, body: { id: 1 } })

    await startSession('memory-match', 'Memory Match', 'Easy')
    await completeSession(1, 85, 300)

    const [, startInit] = fetchMock.mock.calls[0]
    expect(JSON.parse(startInit.body)).toEqual({
      game_type: 'memory-match',
      game_name: 'Memory Match',
      difficulty: 'Easy',
    })
    const [completeUrl, completeInit] = fetchMock.mock.calls[1]
    expect(String(completeUrl)).toContain('/sessions/1/complete')
    expect(completeInit.method).toBe('PATCH')
    expect(JSON.parse(completeInit.body)).toEqual({ score: 85, duration_seconds: 300 })
  })

  it('requests game challenges with the supplied payload', async () => {
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      body: { game_type: 'word-recall', content_key: 'abc', source: 'fallback' },
    })
    const payload = {
      game_type: 'word-recall',
      difficulty: 'easy' as const,
      language: 'English',
      avoid: ['previous-key'],
    }

    await expect(getGameChallenge(payload)).resolves.toMatchObject({ content_key: 'abc' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/games/challenges')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(payload)
  })

  it('requests game recommendations', async () => {
    const recommendations = { 'memory-match': 'easy', 'number-trail': 'hard' }
    const fetchMock = mockFetch({ ok: true, status: 200, body: recommendations })

    await expect(getGameRecommendations()).resolves.toEqual(recommendations)

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/games/recommendations')
    expect(init.method).toBeUndefined()
  })

  it('completes a session with metrics and a content key', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: { id: 12 } })
    const metrics = {
      attempts: 4,
      correct: 3,
      incorrect: 1,
      completed: true,
      hint_used: false,
    }

    await completeSessionWithMetrics(12, 875, 95, metrics, 'content-42')

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/sessions/12/complete')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({
      score: 875,
      duration_seconds: 95,
      metrics,
      content_key: 'content-42',
    })
  })

  it('omits the content key when none is available', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: { id: 13 } })
    const metrics = {
      attempts: 1,
      correct: 1,
      incorrect: 0,
      completed: true,
      hint_used: false,
    }

    await completeSessionWithMetrics(13, 1000, 20, metrics)

    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(String(init.body))).not.toHaveProperty('content_key')
  })

  it('lists session history', async () => {
    const fetchMock = mockFetch({ ok: true, status: 200, body: [] })

    await expect(listSessions()).resolves.toEqual([])
    expect(String(fetchMock.mock.calls[0][0])).toContain('/sessions')
  })

  it('formats unknown errors', () => {
    expect(errorMessage(new ApiError('Expired', 401))).toBe('Expired')
    expect(errorMessage(new Error('Network down'))).toBe('Network down')
    expect(errorMessage('odd')).toBe('Something went wrong. Please try again.')
  })
})
