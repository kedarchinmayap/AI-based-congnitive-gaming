import { describe, expect, it, vi } from 'vitest'
import type { GameController } from '../components/games/types'
import { dispatchCommand, type CommandEnvironment } from './dispatcher'
import { parseCommand } from './parseCommand'
import type { GameCommandAdapter } from './types'

function createController(overrides: Partial<GameController> = {}): GameController {
  return {
    phase: 'playing',
    challenge: null,
    contentVersion: 0,
    session: null,
    elapsedSeconds: 0,
    paused: false,
    busy: false,
    error: null,
    feedback: { kind: 'idle', message: '' },
    score: null,
    metrics: { attempts: 0, correct: 0, incorrect: 0, completed: false, hint_used: false },
    difficulty: 'medium',
    sourceLabel: null,
    setDifficulty: vi.fn(),
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    finish: vi.fn(),
    quit: vi.fn(),
    restart: vi.fn(),
    retry: vi.fn(),
    notify: vi.fn(),
    recordAttempt: vi.fn(),
    useHint: vi.fn(),
    ...overrides,
  }
}

function createEnvironment(): CommandEnvironment {
  return {
    t: (key) => key,
    speak: vi.fn(),
    stopListening: vi.fn(),
    repeatInstructions: vi.fn(),
    repeatFeedback: vi.fn(),
  }
}

describe('dispatchCommand', () => {
  it('stops listening without involving the game adapter', () => {
    const controller = createController()
    const environment = createEnvironment()
    const adapter: GameCommandAdapter = { gameId: 'test', handle: vi.fn() }

    const outcome = dispatchCommand(parseCommand('stop listening'), controller, adapter, environment)

    expect(outcome.handled).toBe(true)
    expect(environment.stopListening).toHaveBeenCalled()
    expect(controller.notify).toHaveBeenCalledWith('commands.stopped', 'info')
    expect(adapter.handle).not.toHaveBeenCalled()
  })

  it('repeats instructions and feedback through the environment', () => {
    const controller = createController()
    const environment = createEnvironment()

    dispatchCommand(parseCommand('repeat instructions'), controller, null, environment)
    dispatchCommand(parseCommand('say that again'), controller, null, environment)

    expect(environment.repeatInstructions).toHaveBeenCalled()
    expect(environment.repeatFeedback).toHaveBeenCalled()
    expect(controller.notify).not.toHaveBeenCalled()
  })

  it('pauses only while playing and explains other phases', () => {
    const playing = createController()
    dispatchCommand(parseCommand('pause'), playing, null, createEnvironment())
    expect(playing.pause).toHaveBeenCalled()
    expect(playing.notify).toHaveBeenCalledWith('commands.paused', 'info')

    const paused = createController({ phase: 'paused' })
    dispatchCommand(parseCommand('pause'), paused, null, createEnvironment())
    expect(paused.pause).not.toHaveBeenCalled()
    expect(paused.notify).toHaveBeenCalledWith('commands.alreadyPaused', 'info')

    const instructions = createController({ phase: 'instructions' })
    dispatchCommand(parseCommand('pause'), instructions, null, createEnvironment())
    expect(instructions.notify).toHaveBeenCalledWith('commands.notPlaying', 'info')
  })

  it('resumes only while paused and explains other phases', () => {
    const paused = createController({ phase: 'paused' })
    dispatchCommand(parseCommand('resume'), paused, null, createEnvironment())
    expect(paused.resume).toHaveBeenCalled()
    expect(paused.notify).toHaveBeenCalledWith('commands.resumed', 'info')

    const playing = createController()
    dispatchCommand(parseCommand('resume'), playing, null, createEnvironment())
    expect(playing.resume).not.toHaveBeenCalled()
    expect(playing.notify).toHaveBeenCalledWith('commands.alreadyPlaying', 'info')

    const results = createController({ phase: 'results' })
    dispatchCommand(parseCommand('resume'), results, null, createEnvironment())
    expect(results.notify).toHaveBeenCalledWith('commands.notPlaying', 'info')
  })

  it('starts from the instructions and explains when it cannot', () => {
    const instructions = createController({ phase: 'instructions' })
    dispatchCommand(parseCommand('start'), instructions, null, createEnvironment())
    expect(instructions.start).toHaveBeenCalled()

    const results = createController({ phase: 'results' })
    dispatchCommand(parseCommand('start'), results, null, createEnvironment())
    expect(results.notify).toHaveBeenCalledWith('commands.finishedHint', 'info')

    const playing = createController()
    dispatchCommand(parseCommand('start'), playing, null, createEnvironment())
    expect(playing.notify).toHaveBeenCalledWith('commands.alreadyStarted', 'info')
  })

  it('blocks game actions until the game is playing', () => {
    const controller = createController({ phase: 'instructions' })
    const adapter: GameCommandAdapter = { gameId: 'test', handle: vi.fn() }

    const outcome = dispatchCommand(parseCommand('one'), controller, adapter, createEnvironment())

    expect(outcome.handled).toBe(true)
    expect(adapter.handle).not.toHaveBeenCalled()
    expect(controller.notify).toHaveBeenCalledWith('commands.notPlaying', 'info')
  })

  it('forwards game intents to the adapter and shows its message', () => {
    const controller = createController()
    const adapter: GameCommandAdapter = {
      gameId: 'test',
      handle: vi.fn(() => ({ handled: true, message: 'commands.noCard', kind: 'info' as const })),
    }

    const outcome = dispatchCommand(parseCommand('zebra'), controller, adapter, createEnvironment())

    expect(outcome).toMatchObject({ handled: true, message: 'commands.noCard' })
    expect(adapter.handle).toHaveBeenCalled()
    expect(controller.notify).toHaveBeenCalledWith('commands.noCard', 'info')
  })

  it('does not notify twice when a handled adapter has no message', () => {
    const controller = createController()
    const adapter: GameCommandAdapter = {
      gameId: 'test',
      handle: vi.fn(() => ({ handled: true })),
    }

    const outcome = dispatchCommand(parseCommand('one'), controller, adapter, createEnvironment())

    expect(outcome.handled).toBe(true)
    expect(controller.notify).not.toHaveBeenCalled()
  })

  it('explains when the game has no adapter or the adapter declines', () => {
    const noAdapter = createController()
    const outcome = dispatchCommand(parseCommand('one'), noAdapter, null, createEnvironment())
    expect(outcome.handled).toBe(false)
    expect(noAdapter.notify).toHaveBeenCalledWith('commands.notUnderstood', 'info')

    const declining = createController()
    const adapter: GameCommandAdapter = {
      gameId: 'test',
      handle: vi.fn(() => ({ handled: false })),
    }
    const declined = dispatchCommand(parseCommand('one'), declining, adapter, createEnvironment())
    expect(declined.handled).toBe(false)
    expect(declining.notify).toHaveBeenCalledWith('commands.notUnderstood', 'info')
  })

  it('reports an unknown command without taking an action', () => {
    const controller = createController()
    const environment = createEnvironment()

    const outcome = dispatchCommand(parseCommand('   '), controller, null, environment)

    expect(outcome.handled).toBe(false)
    expect(controller.notify).toHaveBeenCalledWith('commands.notUnderstood', 'info')
    expect(environment.stopListening).not.toHaveBeenCalled()
  })
})
