import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cancelSpeech,
  findVoiceForLocale,
  isSpeechSupported,
  listVoices,
  speakText,
  splitIntoSpeechChunks,
} from './speech'
import { installSpeechMock, voice } from './testUtils'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('splitIntoSpeechChunks', () => {
  it('normalises whitespace and keeps short text in one chunk', () => {
    expect(splitIntoSpeechChunks('  Take   your time.  ')).toEqual(['Take your time.'])
  })

  it('returns no chunks for empty text', () => {
    expect(splitIntoSpeechChunks('   ')).toEqual([])
  })

  it('splits long text without exceeding the limit', () => {
    const text = `${'A gentle sentence. '.repeat(20)}`
    const chunks = splitIntoSpeechChunks(text, 80)

    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((chunk) => chunk.length <= 80)).toBe(true)
    expect(chunks.join(' ')).toContain('A gentle sentence.')
  })

  it('splits a very long unpunctuated segment at a space boundary', () => {
    const text = 'word '.repeat(60).trim()
    const chunks = splitIntoSpeechChunks(text, 40)

    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((chunk) => chunk.length <= 40)).toBe(true)
  })
})

describe('findVoiceForLocale', () => {
  const voices = [voice('en-GB', 'English UK'), voice('en-US', 'English US'), voice('fr-FR', 'French')]

  it('prefers an exact locale match', () => {
    expect(findVoiceForLocale('en-US', voices)?.name).toBe('English US')
  })

  it('falls back to the same base language', () => {
    expect(findVoiceForLocale('en-AU', voices)?.name).toBe('English UK')
  })

  it('normalises underscores and returns null when nothing matches', () => {
    expect(findVoiceForLocale('fr_FR', voices)?.name).toBe('French')
    expect(findVoiceForLocale('ja', voices)).toBeNull()
  })
})

describe('speech capability', () => {
  it('reports unsupported when the browser has no speech API', () => {
    expect(isSpeechSupported()).toBe(false)
    expect(listVoices()).toEqual([])
    expect(speakText('Hello', { lang: 'en' })).toBe(false)
    expect(() => cancelSpeech()).not.toThrow()
  })

  it('speaks with the selected voice and cancels previous speech', () => {
    const { synth, spoken } = installSpeechMock()

    expect(isSpeechSupported()).toBe(true)
    expect(listVoices()).toHaveLength(1)

    const started = speakText('Hello there.', { lang: 'en', voice: voice('en-US') })

    expect(started).toBe(true)
    expect(synth.cancel).toHaveBeenCalledTimes(1)
    expect(spoken).toHaveLength(1)
    expect(spoken[0].text).toBe('Hello there.')
    expect(spoken[0].lang).toBe('en')
    expect(spoken[0].voice?.lang).toBe('en-US')
  })

  it('does not speak empty text', () => {
    const { synth } = installSpeechMock()

    expect(speakText('   ', { lang: 'en' })).toBe(false)
    expect(synth.speak).not.toHaveBeenCalled()
  })

  it('cancels speech safely', () => {
    const { synth } = installSpeechMock()

    cancelSpeech()

    expect(synth.cancel).toHaveBeenCalledTimes(1)
  })
})
