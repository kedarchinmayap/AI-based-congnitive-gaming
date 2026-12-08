import { describe, expect, it, vi } from 'vitest'
import type { AttentionItem, NumberItem } from '../../lib/api'
import { parseCommand } from '../parseCommand'
import type { CommandTranslate } from './types'
import { createAttentionCommandAdapter } from './attention'
import { createMemoryCommandAdapter } from './memory'
import { createNumberCommandAdapter } from './number'
import { createPatternCommandAdapter } from './pattern'
import { createStoryCommandAdapter } from './story'
import { createWordCommandAdapter } from './word'

const t: CommandTranslate = (key) => key

describe('memory command adapter', () => {
  const cards = [
    { id: 'a1', label: 'Apple', pair_id: 'apple' },
    { id: 'a2', label: 'Apple', pair_id: 'apple' },
    { id: 'b1', label: 'Boat', pair_id: 'boat' },
  ]

  it('selects a card by its label', () => {
    const handleCard = vi.fn()
    const adapter = createMemoryCommandAdapter({
      cards,
      matchedPairs: [],
      flipped: [],
      handleCard,
      t,
    })

    expect(adapter.handle(parseCommand('apple')).handled).toBe(true)
    expect(handleCard).toHaveBeenCalledWith('a1')

    const secondAdapter = createMemoryCommandAdapter({
      cards,
      matchedPairs: [],
      flipped: ['a1'],
      handleCard,
      t,
    })
    secondAdapter.handle(parseCommand('apple'))
    expect(handleCard).toHaveBeenLastCalledWith('a2')
  })

  it('selects a card by its displayed position', () => {
    const handleCard = vi.fn()
    const adapter = createMemoryCommandAdapter({
      cards,
      matchedPairs: [],
      flipped: [],
      handleCard,
      t,
    })

    adapter.handle(parseCommand('card two'))
    expect(handleCard).toHaveBeenCalledWith('a2')
  })

  it('explains when no card matches', () => {
    const adapter = createMemoryCommandAdapter({
      cards,
      matchedPairs: [],
      flipped: [],
      handleCard: vi.fn(),
      t,
    })

    const outcome = adapter.handle(parseCommand('zebra'))
    expect(outcome).toMatchObject({ handled: true, message: 'commands.noCard' })
  })
})

describe('attention command adapter', () => {
  const items: AttentionItem[] = [
    { id: 'i1', label: 'Apple', is_target: true },
    { id: 'i2', label: 'Pear', is_target: true },
    { id: 'i3', label: 'Carrot', is_target: false },
  ]

  function create(selected: string[] = []) {
    const toggleItem = vi.fn()
    const clearSelection = vi.fn()
    const submit = vi.fn()
    const adapter = createAttentionCommandAdapter({
      items,
      selected,
      toggleItem,
      clearSelection,
      submit,
      t,
    })
    return { adapter, toggleItem, clearSelection, submit }
  }

  it('selects every named item in one phrase', () => {
    const { adapter, toggleItem } = create()
    adapter.handle(parseCommand('apple and pear'))
    expect(toggleItem).toHaveBeenCalledWith('i1')
    expect(toggleItem).toHaveBeenCalledWith('i2')
  })

  it('removes a named item that is already selected', () => {
    const { adapter, toggleItem } = create(['i3'])
    adapter.handle(parseCommand('remove carrot'))
    expect(toggleItem).toHaveBeenCalledWith('i3')
  })

  it('submits, clears and undoes through the game handlers', () => {
    const { adapter, clearSelection, submit, toggleItem } = create(['i1', 'i2'])
    adapter.handle(parseCommand('submit'))
    adapter.handle(parseCommand('clear'))
    adapter.handle(parseCommand('undo'))
    expect(submit).toHaveBeenCalled()
    expect(clearSelection).toHaveBeenCalled()
    expect(toggleItem).toHaveBeenCalledWith('i2')
  })

  it('explains when no item matches', () => {
    const { adapter } = create()
    expect(adapter.handle(parseCommand('banana'))).toMatchObject({
      handled: true,
      message: 'commands.noItem',
    })
  })
})

describe('pattern and word command adapters', () => {
  it('chooses a pattern option by name or position', () => {
    const choose = vi.fn()
    const adapter = createPatternCommandAdapter({
      options: ['Triangle', 'Circle', 'Square'],
      chosen: null,
      choose,
      clearChoice: vi.fn(),
      t,
    })

    adapter.handle(parseCommand('circle'))
    expect(choose).toHaveBeenCalledWith('Circle')

    adapter.handle(parseCommand('the third one'))
    expect(choose).toHaveBeenLastCalledWith('Square')
  })

  it('chooses a word option and explains a missing match', () => {
    const choose = vi.fn()
    const adapter = createWordCommandAdapter({
      options: ['Cold', 'Warm', 'Blue'],
      chosen: null,
      choose,
      clearChoice: vi.fn(),
      t,
    })

    adapter.handle(parseCommand('warm'))
    expect(choose).toHaveBeenCalledWith('Warm')

    expect(adapter.handle(parseCommand('purple'))).toMatchObject({
      handled: true,
      message: 'commands.noAnswer',
    })
  })

  it('asks for an answer when submit is said without a choice', () => {
    const submitChoice = vi.fn()
    const adapter = createPatternCommandAdapter({
      options: ['Triangle', 'Circle'],
      chosen: null,
      choose: submitChoice,
      clearChoice: vi.fn(),
      t,
    })

    expect(adapter.handle(parseCommand('submit'))).toMatchObject({
      handled: true,
      message: 'commands.chooseAnswer',
    })
    expect(submitChoice).not.toHaveBeenCalled()
  })
})

describe('number command adapter', () => {
  const items: NumberItem[] = [
    { id: 'n3', label: '3', order: 3 },
    { id: 'n1', label: '1', order: 1 },
    { id: 'n2', label: '2', order: 2 },
  ]

  function create(orderedIds: string[] = []) {
    const select = vi.fn()
    const undo = vi.fn()
    const clear = vi.fn()
    const adapter = createNumberCommandAdapter({ items, orderedIds, select, undo, clear, t })
    return { adapter, select, undo, clear }
  }

  it('selects a number by its spoken value', () => {
    const { adapter, select } = create()
    adapter.handle(parseCommand('two'))
    expect(select).toHaveBeenCalledWith('n2')
  })

  it('selects a number by its label', () => {
    const { adapter, select } = create()
    adapter.handle(parseCommand('number 3'))
    expect(select).toHaveBeenCalledWith('n3')
  })

  it('does not select a number twice', () => {
    const { adapter, select } = create(['n1'])
    expect(adapter.handle(parseCommand('one'))).toMatchObject({
      handled: true,
      message: 'commands.alreadyChosen',
    })
    expect(select).not.toHaveBeenCalled()
  })

  it('supports undo, clear and a submit prompt', () => {
    const { adapter, undo, clear } = create(['n1'])
    adapter.handle(parseCommand('undo'))
    adapter.handle(parseCommand('clear'))
    expect(adapter.handle(parseCommand('submit'))).toMatchObject({
      handled: true,
      message: 'commands.chooseNextNumber',
    })
    expect(undo).toHaveBeenCalled()
    expect(clear).toHaveBeenCalled()
  })

  it('explains when no number matches', () => {
    const { adapter } = create()
    expect(adapter.handle(parseCommand('ninety nine'))).toMatchObject({
      handled: true,
      message: 'commands.noNumber',
    })
  })
})

describe('story command adapter', () => {
  const displaySteps = [
    { id: 's0', text: 'First, wake up.' },
    { id: 's1', text: 'Next, brush your teeth.' },
    { id: 's2', text: 'Then, eat breakfast.' },
  ]

  function create(ordered = [] as typeof displaySteps) {
    const chooseStep = vi.fn()
    const moveUp = vi.fn()
    const moveDown = vi.fn()
    const checkOrder = vi.fn()
    const removeLast = vi.fn()
    const clear = vi.fn()
    const adapter = createStoryCommandAdapter({
      displaySteps,
      ordered,
      chooseStep,
      moveUp,
      moveDown,
      checkOrder,
      removeLast,
      clear,
      t,
    })
    return { adapter, chooseStep, moveUp, moveDown, checkOrder, removeLast, clear }
  }

  it('chooses a sentence from a few spoken words', () => {
    const { adapter, chooseStep } = create()
    adapter.handle(parseCommand('brush your teeth'))
    expect(chooseStep).toHaveBeenCalledWith(displaySteps[1])
  })

  it('chooses a sentence by its displayed position', () => {
    const { adapter, chooseStep } = create()
    adapter.handle(parseCommand('sentence 3'))
    expect(chooseStep).toHaveBeenCalledWith(displaySteps[2])
  })

  it('checks and moves the chosen order', () => {
    const { adapter, checkOrder, moveUp, moveDown } = create([displaySteps[0], displaySteps[1]])
    adapter.handle(parseCommand('check my order'))
    adapter.handle(parseCommand('move the first one up'))
    adapter.handle(parseCommand('move the second one down'))
    expect(checkOrder).toHaveBeenCalled()
    expect(moveUp).toHaveBeenCalledWith(0)
    expect(moveDown).toHaveBeenCalledWith(1)
  })

  it('clears and removes the last sentence', () => {
    const { adapter, clear, removeLast } = create([displaySteps[0]])
    adapter.handle(parseCommand('clear'))
    adapter.handle(parseCommand('undo'))
    expect(clear).toHaveBeenCalled()
    expect(removeLast).toHaveBeenCalled()
  })
})
