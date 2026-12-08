import type { ChallengeResponse } from '../../lib/api'

const base = {
  source: 'llm' as const,
  difficulty: 'medium' as const,
}

export const memoryChallenge: ChallengeResponse = {
  ...base,
  game_type: 'memory-match',
  title: 'Fruit Pairs',
  instructions: 'Turn over two cards and find the matching pairs.',
  content_key: 'memory-test-1',
  content: {
    cards: [
      { id: 'a1', label: 'Apple', pair_id: 'apple' },
      { id: 'a2', label: 'Apple', pair_id: 'apple' },
      { id: 'b1', label: 'Boat', pair_id: 'boat' },
      { id: 'b2', label: 'Boat', pair_id: 'boat' },
      { id: 'c1', label: 'Cat', pair_id: 'cat' },
      { id: 'c2', label: 'Cat', pair_id: 'cat' },
    ],
    explanation: 'The two matching cards belong to the same pair.',
  },
}

export const patternChallenge: ChallengeResponse = {
  ...base,
  game_type: 'pattern-puzzle',
  title: 'Shape Sequence',
  instructions: 'Look at the shapes and choose what comes next.',
  content_key: 'pattern-test-1',
  content: {
    sequence: ['▲', '▲', '▲'],
    options: ['▲', '●', '■'],
    answer: '▲',
    explanation: 'The triangle is repeated.',
  },
}

export const attentionChallenge: ChallengeResponse = {
  ...base,
  game_type: 'attention-sort',
  title: 'Find the Fruit',
  instructions: 'Choose every item that is a fruit.',
  content_key: 'attention-test-1',
  content: {
    target: 'Fruit',
    items: [
      { id: 'i1', label: 'Apple', is_target: true },
      { id: 'i2', label: 'Pear', is_target: true },
      { id: 'i3', label: 'Carrot', is_target: false },
      { id: 'i4', label: 'Bread', is_target: false },
    ],
    explanation: 'These items belong to the chosen group.',
  },
}

export const wordChallenge: ChallengeResponse = {
  ...base,
  game_type: 'word-recall',
  title: 'Word Partners',
  instructions: 'Choose the word that goes with the prompt.',
  content_key: 'word-test-1',
  content: {
    prompt: 'Sun',
    options: ['Cold', 'Warm', 'Blue'],
    answer: 'Warm',
    explanation: 'The sun feels warm.',
  },
}

export const numberChallenge: ChallengeResponse = {
  ...base,
  game_type: 'number-trail',
  title: 'Number Path',
  instructions: 'Choose the numbers in ascending order.',
  content_key: 'number-test-1',
  content: {
    items: [
      { id: 'n3', label: '3', order: 3 },
      { id: 'n1', label: '1', order: 1 },
      { id: 'n2', label: '2', order: 2 },
    ],
    hint: 'Start with the smallest number.',
    explanation: 'Numbers get larger as you move from left to right.',
  },
}

export const storyChallenge: ChallengeResponse = {
  ...base,
  game_type: 'story-order',
  title: 'Morning Story',
  instructions: 'Put the sentences in the order they happened.',
  content_key: 'story-test-1',
  content: {
    steps: ['First, wake up.', 'Next, brush your teeth.', 'Then, eat breakfast.'],
    hint: 'Morning routines happen one after another.',
    explanation: 'Everyday tasks work best one step at a time.',
  },
}
