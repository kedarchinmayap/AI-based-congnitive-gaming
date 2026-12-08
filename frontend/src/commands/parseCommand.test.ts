import { describe, expect, it } from 'vitest'
import { parseCommand } from './parseCommand'

describe('parseCommand', () => {
  it('recognises the start command only as a whole phrase', () => {
    expect(parseCommand('start').intent).toBe('start')
    expect(parseCommand('Please start the game.').intent).toBe('start')
    expect(parseCommand('go home').intent).toBe('answer')
  })

  it('gives “start over” priority over the start command', () => {
    expect(parseCommand('start over').intent).toBe('clear')
  })

  it('recognises instruction and feedback repetition', () => {
    expect(parseCommand('repeat instructions').intent).toBe('repeat-instructions')
    expect(parseCommand('read the instructions again').intent).toBe('repeat-instructions')
    expect(parseCommand('say that again').intent).toBe('repeat-feedback')
  })

  it('recognises stop listening before pause', () => {
    expect(parseCommand('stop listening').intent).toBe('stop-listening')
    expect(parseCommand('stop the microphone').intent).toBe('stop-listening')
    expect(parseCommand('stop').intent).toBe('pause')
  })

  it('recognises pause and resume', () => {
    expect(parseCommand('pause').intent).toBe('pause')
    expect(parseCommand('take a break').intent).toBe('pause')
    expect(parseCommand('continue playing').intent).toBe('resume')
    expect(parseCommand('carry on').intent).toBe('resume')
  })

  it('recognises submit, undo and clear', () => {
    expect(parseCommand('check my choices').intent).toBe('submit')
    expect(parseCommand("I'm done").intent).toBe('submit')
    expect(parseCommand('go back').intent).toBe('undo')
    expect(parseCommand('clear everything').intent).toBe('clear')
  })

  it('parses positions for move commands', () => {
    const command = parseCommand('move sentence 2 up')
    expect(command.intent).toBe('move-up')
    expect(command.index).toBe(2)

    const ordinal = parseCommand('move the second one down')
    expect(ordinal.intent).toBe('move-down')
    expect(ordinal.index).toBe(2)
  })

  it('leaves ordinary answers untouched', () => {
    const command = parseCommand('  Apple  ')
    expect(command.intent).toBe('answer')
    expect(command.transcript).toBe('Apple')
  })

  it('returns unknown for an empty utterance', () => {
    expect(parseCommand('   ').intent).toBe('unknown')
  })
})
