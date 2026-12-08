/**
 * Game catalogue used for display and to launch each playable activity.
 * All patient statistics and scores come from the authenticated backend APIs.
 */
import {
  Brain,
  Gamepad2,
  Languages,
  MessageSquare,
  Puzzle,
  Target,
  type LucideIcon,
} from 'lucide-react'
import type { TranslationKey } from '../i18n'

export type Tone = 'sky' | 'mint' | 'amber' | 'violet'
export type GameCategory = 'Memory' | 'Attention' | 'Problem solving' | 'Language'
export type Difficulty = 'Easy' | 'Moderate' | 'Challenging'

export interface Game {
  /** Stable id used by routes, recommendations and the API. Never translated. */
  id: string
  /** Canonical English game_name sent to the API. Never translated. */
  title: string
  titleKey: TranslationKey
  description: string
  descriptionKey: TranslationKey
  category: GameCategory
  categoryKey: TranslationKey
  difficulty: Difficulty
  difficultyKey: TranslationKey
  durationMinutes: number
  icon: LucideIcon
  tone: Tone
}

export interface ChartPoint {
  label: string
  value: number
}

export const games: Game[] = [
  {
    id: 'memory-match',
    title: 'Memory Match',
    titleKey: 'game.title.memory-match',
    description: 'Turn over cards and find matching pairs at your own pace.',
    descriptionKey: 'game.description.memory-match',
    category: 'Memory',
    categoryKey: 'games.filter.memory',
    difficulty: 'Easy',
    difficultyKey: 'difficulty.easy',
    durationMinutes: 5,
    icon: Brain,
    tone: 'sky',
  },
  {
    id: 'attention-sort',
    title: 'Attention Sort',
    titleKey: 'game.title.attention-sort',
    description: 'An attention exercise: find every item that matches the category.',
    descriptionKey: 'game.description.attention-sort',
    category: 'Attention',
    categoryKey: 'games.filter.attention',
    difficulty: 'Moderate',
    difficultyKey: 'difficulty.moderate',
    durationMinutes: 8,
    icon: Target,
    tone: 'mint',
  },
  {
    id: 'pattern-puzzle',
    title: 'Pattern Puzzle',
    titleKey: 'game.title.pattern-puzzle',
    description: 'Complete the missing piece in a sequence of shapes and colours.',
    descriptionKey: 'game.description.pattern-puzzle',
    category: 'Problem solving',
    categoryKey: 'games.filter.problemSolving',
    difficulty: 'Moderate',
    difficultyKey: 'difficulty.moderate',
    durationMinutes: 10,
    icon: Puzzle,
    tone: 'violet',
  },
  {
    id: 'word-recall',
    title: 'Word Recall',
    titleKey: 'game.title.word-recall',
    description: 'A word-association game: choose the word that goes with the prompt.',
    descriptionKey: 'game.description.word-recall',
    category: 'Language',
    categoryKey: 'games.filter.language',
    difficulty: 'Easy',
    difficultyKey: 'difficulty.easy',
    durationMinutes: 6,
    icon: Languages,
    tone: 'amber',
  },
  {
    id: 'number-trail',
    title: 'Number Trail',
    titleKey: 'game.title.number-trail',
    description: 'An attention exercise: follow the numbers in order, one gentle step at a time.',
    descriptionKey: 'game.description.number-trail',
    category: 'Attention',
    categoryKey: 'games.filter.attention',
    difficulty: 'Challenging',
    difficultyKey: 'difficulty.challenging',
    durationMinutes: 12,
    icon: Gamepad2,
    tone: 'sky',
  },
  {
    id: 'story-order',
    title: 'Story Order',
    titleKey: 'game.title.story-order',
    description: 'Put the sentences of a short story back into the right order.',
    descriptionKey: 'game.description.story-order',
    category: 'Language',
    categoryKey: 'games.filter.language',
    difficulty: 'Moderate',
    difficultyKey: 'difficulty.moderate',
    durationMinutes: 9,
    icon: MessageSquare,
    tone: 'mint',
  },
]

export const gameDurations = Object.fromEntries(
  games.map((game) => [game.id, game.durationMinutes]),
) as Record<string, number>
