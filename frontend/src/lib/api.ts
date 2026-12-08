/** Typed client for the FastAPI backend. */
import { translateActive } from '../i18n'


export interface HealthResponse {
  status: 'ok'
  service: string
  version: string
  database: 'connected'
}

export interface UserResponse {
  id: number
  email: string
  created_at: string
}

export interface ProfileResponse {
  id: number
  full_name: string
  preferred_language: string
  date_of_birth: string | null
  age: number | null
  caregiver_email: string | null
  phone: string | null
  address: string | null
  condition: string | null
  care_plan: string | null
  emergency_contact_name: string | null
  emergency_contact_relation: string | null
  emergency_contact_phone: string | null
  created_at: string
}

export interface AuthResponse {
  user: UserResponse
  profile: ProfileResponse
}

export interface RegisterPayload {
  full_name: string
  email: string
  password: string
  date_of_birth?: string | null
  caregiver_email?: string | null
  preferred_language?: string
}

export type ProfileUpdate = Partial<
  Pick<
    ProfileResponse,
    | 'full_name'
    | 'preferred_language'
    | 'date_of_birth'
    | 'caregiver_email'
    | 'phone'
    | 'address'
    | 'condition'
    | 'care_plan'
    | 'emergency_contact_name'
    | 'emergency_contact_relation'
    | 'emergency_contact_phone'
  >
>

export interface ChartPoint {
  label: string
  value: number
}

export interface ActivityItem {
  id: number
  title: string
  detail: string
  when: string
  game_type: string
  score: number
  completed_at: string
}

export interface DashboardResponse {
  first_name: string
  is_new: boolean
  care_plan: string
  games_played: number
  current_streak: number
  best_streak: number
  active_days: number
  total_minutes: number
  daily_goal_minutes: number
  daily_minutes: number
  weekly_minutes: number
  weekly_activity: ChartPoint[]
  recent_activity: ActivityItem[]
}

export interface SkillResponse {
  name: string
  score: number
  game_type: string
}

export interface MilestoneResponse {
  id: string
  title: string
  detail: string
  when: string
}

export interface ProgressResponse {
  range: string
  average_score: number
  improvement: number
  sessions: number
  consistency: number
  current_streak: number
  best_streak: number
  total_minutes: number
  chart: ChartPoint[]
  skills: SkillResponse[]
  milestones: MilestoneResponse[]
}

export interface SessionResponse {
  id: number
  game_type: string
  game_name: string
  difficulty: string
  score: number | null
  duration_seconds: number
  completed: boolean
  started_at: string
  completed_at: string | null
}

// ---------------------------------------------------------------------------
// AI-assisted game content
// ---------------------------------------------------------------------------

/** Difficulty values used by the challenge and recommendation endpoints. */
export type ChallengeDifficulty = 'easy' | 'medium' | 'hard'

export interface MemoryCard {
  id: string
  label: string
  pair_id: string
}

export interface MemoryContent {
  cards: MemoryCard[]
  explanation?: string
}

export interface PatternContent {
  sequence: string[]
  options: string[]
  answer: string
  explanation: string
}

export interface AttentionItem {
  id: string
  label: string
  is_target: boolean
}

export interface AttentionContent {
  target: string
  items: AttentionItem[]
  explanation?: string
}

export interface WordContent {
  prompt: string
  options: string[]
  answer: string
  /** Optional curated alternatives supplied with the challenge content. */
  answers_match?: string[]
  explanation: string
}

export interface NumberItem {
  id: string
  label: string
  order: number
}

export interface NumberContent {
  items: NumberItem[]
  hint: string
  explanation?: string
}

export interface StoryContent {
  steps: string[]
  hint: string
  explanation?: string
}

export type ChallengeContent =
  | MemoryContent
  | PatternContent
  | AttentionContent
  | WordContent
  | NumberContent
  | StoryContent

export interface ChallengeRequest {
  game_type: string
  difficulty: ChallengeDifficulty
  language?: string
  avoid?: string[]
}

export interface ChallengeResponse {
  game_type: string
  difficulty: ChallengeDifficulty
  title: string
  instructions: string
  content: ChallengeContent
  source: 'llm' | 'fallback'
  content_key: string
}

export interface GameMetrics {
  attempts: number
  correct: number
  incorrect: number
  completed: boolean
  hint_used: boolean
}

export type GameRecommendations = Record<string, ChallengeDifficulty>

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api').replace(
  /\/$/,
  '',
)

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string | { msg?: string }[] }
    if (typeof body.detail === 'string') return body.detail
    if (Array.isArray(body.detail)) {
      return body.detail
        .map((item) => item.msg ?? translateActive('api.invalidValue'))
        .join('; ')
    }
  } catch {
    // Fall through to the generic message when the body is not JSON.
  }
  return translateActive('api.requestFailed', { status: response.status })
}

/** Perform an authenticated request against the configured API base URL. */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  })

  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Perform a GET request against the configured API base URL. */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return request<T>(path, { signal })
}

export const checkHealth = (signal?: AbortSignal): Promise<HealthResponse> =>
  apiGet<HealthResponse>('/health', signal)

// ---------------------------------------------------------------------------
// Authentication and profiles
// ---------------------------------------------------------------------------

export const registerPatient = (payload: RegisterPayload): Promise<AuthResponse> =>
  request('/auth/register', { method: 'POST', body: JSON.stringify(payload) })

export const loginPatient = (email: string, password: string): Promise<AuthResponse> =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

export const logoutPatient = (): Promise<{ message: string }> =>
  request('/auth/logout', { method: 'POST' })

export const getMe = (): Promise<AuthResponse> => request('/auth/me')

export const getProfile = (): Promise<ProfileResponse> => request('/profile')

export const updateProfile = (payload: ProfileUpdate): Promise<ProfileResponse> =>
  request('/profile', { method: 'PATCH', body: JSON.stringify(payload) })

// ---------------------------------------------------------------------------
// Dashboard, progress and game sessions
// ---------------------------------------------------------------------------

export const getDashboard = (signal?: AbortSignal): Promise<DashboardResponse> =>
  apiGet<DashboardResponse>('/dashboard/summary', signal)

export const getProgress = (range: string, signal?: AbortSignal): Promise<ProgressResponse> =>
  apiGet<ProgressResponse>(`/progress/summary?range=${encodeURIComponent(range)}`, signal)

export const startSession = (
  gameType: string,
  gameName: string,
  difficulty: string,
): Promise<SessionResponse> =>
  request('/sessions', {
    method: 'POST',
    body: JSON.stringify({ game_type: gameType, game_name: gameName, difficulty }),
  })

export const completeSession = (
  sessionId: number,
  score: number,
  durationSeconds: number,
): Promise<SessionResponse> =>
  request(`/sessions/${sessionId}/complete`, {
    method: 'PATCH',
    body: JSON.stringify({ score, duration_seconds: durationSeconds }),
  })

/** Complete a session with the gameplay metrics gathered by a game component. */
export const completeSessionWithMetrics = (
  sessionId: number,
  score: number,
  durationSeconds: number,
  metrics: GameMetrics,
  contentKey?: string,
): Promise<SessionResponse> =>
  request(`/sessions/${sessionId}/complete`, {
    method: 'PATCH',
    body: JSON.stringify({
      score,
      duration_seconds: durationSeconds,
      metrics,
      ...(contentKey ? { content_key: contentKey } : {}),
    }),
  })

/** Fetch freshly generated (or ready-made) content for one game. */
export const getGameChallenge = (payload: ChallengeRequest): Promise<ChallengeResponse> =>
  request('/games/challenges', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

/** Fetch the recommended difficulty for every game type. */
export const getGameRecommendations = (): Promise<GameRecommendations> =>
  request<GameRecommendations>('/games/recommendations')

export const listSessions = (): Promise<SessionResponse[]> => apiGet<SessionResponse[]>('/sessions')

export const getSession = (sessionId: number): Promise<SessionResponse> =>
  apiGet<SessionResponse>(`/sessions/${sessionId}`)

/** Normalise unknown errors into a user-friendly message. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return translateActive('api.genericError')
}
