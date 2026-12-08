import { describe, expect, it } from 'vitest'
import {
  containsPhrase,
  containsWord,
  findLabelIndexes,
  findOptionIndex,
  parseOrdinalIndex,
  parseSpokenNumber,
  toAsciiDigits,
} from './matching'

describe('speech matching', () => {
  it('matches multi-word phrases on word boundaries', () => {
    expect(containsPhrase('please start the game', 'start the game')).toBe(true)
    expect(containsPhrase('restart the game', 'start')).toBe(false)
  })

  it('requires single words to match the whole utterance', () => {
    expect(containsPhrase('pause', 'pause')).toBe(true)
    expect(containsPhrase('pause for me', 'pause')).toBe(false)
  })

  it('finds single-word labels inside a longer phrase', () => {
    expect(containsWord('apple and pear', 'apple')).toBe(true)
    expect(containsWord('restart the game', 'start')).toBe(false)
  })

  it('finds option labels, ordinals and explicit positions', () => {
    const options = ['Cold', 'Warm', 'Blue']
    expect(findOptionIndex('warm', options)).toBe(1)
    expect(findOptionIndex('the third one', options)).toBe(2)
    expect(findOptionIndex('anything', options, 1)).toBe(0)
    expect(findOptionIndex('nothing like it', options)).toBe(-1)
  })

  it('finds several labels in one phrase', () => {
    expect(findLabelIndexes('apple and pear', ['Apple', 'Pear', 'Carrot'])).toEqual([0, 1])
    expect(findLabelIndexes('carrot please', ['Apple', 'Pear', 'Carrot'])).toEqual([2])
  })

  it('reads ordinals and small numbers', () => {
    expect(parseOrdinalIndex('the second one')).toBe(2)
    expect(parseSpokenNumber('three')).toBe(3)
    expect(parseSpokenNumber('number 12')).toBe(12)
    expect(parseSpokenNumber('twenty one')).toBe(21)
    expect(parseSpokenNumber('no number here')).toBeNull()
  })

  it('converts native digits for matching only', () => {
    expect(toAsciiDigits('٣')).toBe('3')
    expect(toAsciiDigits('३')).toBe('3')
    expect(toAsciiDigits('abc')).toBe('abc')
  })
})
