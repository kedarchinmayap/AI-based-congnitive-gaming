/** Visual metadata for the existing static game catalogue. */
import { Brain, Gamepad2, Languages, MessageSquare, Puzzle, Target, type LucideIcon } from 'lucide-react'
import type { Tone } from '../data/sampleData'

const icons: Record<string, LucideIcon> = {
  'memory-match': Brain,
  'attention-sort': Target,
  'pattern-puzzle': Puzzle,
  'word-recall': Languages,
  'number-trail': Gamepad2,
  'story-order': MessageSquare,
}

const tones: Record<string, Tone> = {
  'memory-match': 'sky',
  'attention-sort': 'mint',
  'pattern-puzzle': 'violet',
  'word-recall': 'amber',
  'number-trail': 'sky',
  'story-order': 'mint',
}

export const iconForGameType = (gameType: string): LucideIcon =>
  icons[gameType] ?? Gamepad2

export const toneForGameType = (gameType: string): Tone => tones[gameType] ?? 'sky'
