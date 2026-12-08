import { describe, expect, it } from 'vitest'
import type {
  AttentionContent,
  GameMetrics,
  MemoryCard,
  NumberContent,
  PatternContent,
  WordContent,
} from '../../lib/api'
import {
  answersMatch,
  calculateLocalScore,
  checkMemoryMatch,
  difficultyFromRecommendation,
  evaluateAttentionSelection,
  evaluateNumberOrder,
  evaluatePatternAnswer,
  evaluateStoryOrder,
  evaluateWordAnswer,
  normalizeAnswer,
  shuffle,
} from './engine'

const metrics = (overrides: Partial<GameMetrics> = {}): GameMetrics => ({
  attempts: 0,
  correct: 0,
  incorrect: 0,
  completed: false,
  hint_used: false,
  ...overrides,
})

const cards: MemoryCard[] = [
  { id: 'a1', label: 'Apple', pair_id: 'apple' },
  { id: 'a2', label: 'Apple', pair_id: 'apple' },
  { id: 'b1', label: 'Boat', pair_id: 'boat' },
  { id: 'b2', label: 'Boat', pair_id: 'boat' },
]

const pattern: PatternContent = {
  sequence: ['▲', '▲', '▲'],
  options: ['▲', '●', '■'],
  answer: '▲',
  explanation: 'The shape stays the same.',
}

const attention: AttentionContent = {
  target: 'Fruit',
  items: [
    { id: 'i1', label: 'Apple', is_target: true },
    { id: 'i2', label: 'Pear', is_target: true },
    { id: 'i3', label: 'Carrot', is_target: false },
    { id: 'i4', label: 'Bread', is_target: false },
  ],
}

const word: WordContent = {
  prompt: 'Sun',
  options: ['Cold', 'Warm', 'Blue'],
  answer: 'Warm',
  explanation: 'The sun feels warm.',
}

const numbers: NumberContent = {
  items: [
    { id: 'n3', label: '3', order: 3 },
    { id: 'n1', label: '1', order: 1 },
    { id: 'n2', label: '2', order: 2 },
  ],
  hint: 'Begin with the smallest number.',
}

describe('shuffle', () => {
  it('returns a deterministic order for the same seed', () => {
    const input = [1, 2, 3, 4, 5, 6]
    expect(shuffle(input, 'round-1')).toEqual(shuffle(input, 'round-1'))
  })

  it('uses different orders for different seeds', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    expect(shuffle(input, 'first')).not.toEqual(shuffle(input, 'second'))
  })

  it('does not mutate the input and keeps every item', () => {
    const input = ['a', 'b', 'c', 'd']
    const result = shuffle(input, 42)
    expect(input).toEqual(['a', 'b', 'c', 'd'])
    expect([...result].sort()).toEqual([...input].sort())
  })
})

describe('checkMemoryMatch', () => {
  it('accepts two cards from the same pair', () => {
    expect(checkMemoryMatch(['a1', 'a2'], cards)).toBe(true)
    expect(checkMemoryMatch([cards[2], cards[3]], cards)).toBe(true)
  })

  it('rejects different pairs, repeated cards and incomplete selections', () => {
    expect(checkMemoryMatch(['a1', 'b1'], cards)).toBe(false)
    expect(checkMemoryMatch(['a1', 'a1'], cards)).toBe(false)
    expect(checkMemoryMatch(['a1'], cards)).toBe(false)
    expect(checkMemoryMatch(['a1', 'missing'], cards)).toBe(false)
  })
})

describe('answer validators', () => {
  it('checks pattern answers ignoring case and spacing', () => {
    expect(evaluatePatternAnswer(pattern, '▲')).toBe(true)
    expect(evaluatePatternAnswer(pattern, ' ● ')).toBe(false)
    expect(evaluatePatternAnswer({ ...pattern, answer: 'Blue Sky' }, '  blue sky ')).toBe(true)
  })

  it('checks word-association answers ignoring case and spacing', () => {
    expect(evaluateWordAnswer(word, 'Warm')).toBe(true)
    expect(evaluateWordAnswer(word, ' warm ')).toBe(true)
    expect(evaluateWordAnswer(word, 'Cold')).toBe(false)
  })

  it('reports correct, incorrect and missed attention selections', () => {
    expect(evaluateAttentionSelection(attention, ['i1', 'i2'])).toEqual({
      correct: 2,
      incorrect: 0,
      missed: 0,
      isCorrect: true,
    })
    expect(evaluateAttentionSelection(attention, ['i1', 'i3'])).toEqual({
      correct: 1,
      incorrect: 1,
      missed: 1,
      isCorrect: false,
    })
    expect(evaluateAttentionSelection(attention, []).isCorrect).toBe(false)
  })
})

describe('Unicode-aware answer matching', () => {
  it('normalizes composition, hidden controls and case', () => {
    expect(normalizeAnswer('  W\u200bARM\u200f\u202e  ')).toBe('warm')
    expect(normalizeAnswer('क\u093c')).toBe(normalizeAnswer('क़'))
    expect(normalizeAnswer('Straße')).toBe(normalizeAnswer('strasse'))
  })

  it('compares pattern and story text in native scripts', () => {
    const devanagari = { ...pattern, sequence: ['▲'], answer: 'क़' }
    expect(evaluatePatternAnswer(devanagari, 'क\u093c')).toBe(true)
    expect(evaluatePatternAnswer(devanagari, 'क\u200b़')).toBe(true)
    expect(evaluateStoryOrder(['क़', 'दूसरा'], ['क\u093c', 'दूसरा'])).toMatchObject({
      complete: true,
      correct: 2,
    })
  })

  it('accepts reviewed equivalents only in their own language', () => {
    const couch: WordContent = {
      prompt: 'Seat',
      options: ['Sofa', 'Couch'],
      answer: 'sofa',
      explanation: 'A sofa is a couch.',
    }
    const car: WordContent = {
      prompt: 'Vehicle',
      options: ['Coche', 'Automóvil'],
      answer: 'coche',
      explanation: 'Un coche es un automóvil.',
    }

    expect(answersMatch('couch', 'sofa', 'en')).toBe(true)
    expect(answersMatch('television', 'TV', 'en')).toBe(true)
    expect(evaluateWordAnswer(couch, 'Couch', 'en')).toBe(true)
    expect(evaluateWordAnswer(couch, 'couch', 'es')).toBe(false)
    expect(evaluateWordAnswer(car, 'automóvil', 'es')).toBe(true)
    expect(evaluateWordAnswer(car, 'automóvil', 'en')).toBe(false)
  })

  it('honours curated answers supplied with the challenge', () => {
    const challenge: WordContent = {
      ...word,
      answers_match: ['cozy'],
    }
    expect(evaluateWordAnswer(challenge, 'COZY', 'en')).toBe(true)
  })

  it('orders Number Trail by item order, never by digit labels', () => {
    const nativeDigits: NumberContent = {
      items: [
        { id: 'n3', label: '३', order: 3 },
        { id: 'n1', label: '१', order: 1 },
        { id: 'n2', label: '२', order: 2 },
      ],
      hint: 'Begin with the smallest number.',
    }
    expect(evaluateNumberOrder(nativeDigits, ['n1', 'n2', 'n3'])).toEqual({
      complete: true,
      correct: 3,
      nextExpected: null,
    })
  })
})

describe('order validators', () => {
  it('evaluates number trails against ascending order', () => {
    expect(evaluateNumberOrder(numbers, ['n1'])).toEqual({
      complete: false,
      correct: 1,
      nextExpected: 'n2',
    })
    expect(evaluateNumberOrder(numbers, ['n1', 'n3'])).toEqual({
      complete: false,
      correct: 1,
      nextExpected: 'n3',
    })
    expect(evaluateNumberOrder(numbers, ['n1', 'n2', 'n3'])).toEqual({
      complete: true,
      correct: 3,
      nextExpected: null,
    })
  })

  it('evaluates story steps in their original order', () => {
    const steps = ['First.', 'Next.', 'Last.']
    expect(evaluateStoryOrder(steps, ['First.']).nextExpected).toBe('Next.')
    expect(evaluateStoryOrder(steps, ['Last.', 'Next.']).correct).toBe(0)
    expect(evaluateStoryOrder(steps, steps)).toEqual({
      complete: true,
      correct: 3,
      nextExpected: null,
    })
  })
})

describe('calculateLocalScore', () => {
  it('mirrors the backend accuracy, completion and time bonuses', () => {
    expect(
      calculateLocalScore(
        metrics({ attempts: 5, correct: 4, incorrect: 1, completed: true }),
        90,
        'pattern-puzzle',
      ),
    ).toBe(890)
  })

  it('uses correct and incorrect counts, not total attempts, for accuracy', () => {
    expect(
      calculateLocalScore(
        metrics({ attempts: 50, correct: 4, incorrect: 1, completed: true }),
        90,
        'pattern-puzzle',
      ),
    ).toBe(890)
  })

  it('reduces the time bonus by one point per 30 seconds over target', () => {
    expect(
      calculateLocalScore(metrics({ correct: 1, incorrect: 1 }), 450, 'memory-match'),
    ).toBe(449)
  })

  it('clamps to 0..1000', () => {
    expect(calculateLocalScore(metrics({ correct: 2, completed: true }), 0)).toBe(1000)
    expect(calculateLocalScore(metrics({ incorrect: 4 }), 6000)).toBe(0)
  })

  it('handles a session with no attempts', () => {
    expect(calculateLocalScore(metrics(), 0)).toBe(50)
  })
})

describe('difficultyFromRecommendation', () => {
  it('reads a value from a recommendation map', () => {
    expect(
      difficultyFromRecommendation({ 'memory-match': 'hard' }, 'easy', 'memory-match'),
    ).toBe('hard')
    expect(
      difficultyFromRecommendation({ 'memory-match': 'invalid' as 'easy' }, 'medium', 'memory-match'),
    ).toBe('medium')
  })

  it('accepts single values and catalogue labels', () => {
    expect(difficultyFromRecommendation('easy', 'hard')).toBe('easy')
    expect(difficultyFromRecommendation('Moderate', 'hard')).toBe('medium')
    expect(difficultyFromRecommendation('Challenging', 'easy')).toBe('hard')
    expect(difficultyFromRecommendation(undefined, 'medium')).toBe('medium')
  })
})
