import { describe, expect, it, vi } from 'vitest'
import type { Range } from './bindings'
import { FRESH_FOR, type RecapCalls, RecapState } from './recap.svelte'
import { NOW, answer, never, recap, refusal, stateOf } from './recapFakes'

const WRITTEN = recap()

const reading = () => vi.fn<RecapCalls['recap']>(() => answer(WRITTEN))

describe('RecapState', () => {
  it('starts on now with nothing read', () => {
    const state = new RecapState(1, { recap: reading() })
    expect(state.range).toBe('now')
    expect(state.of('now')).toEqual({ recap: null, reading: false, error: null })
  })

  it('asks once on a load and shows the answer', async () => {
    const calls = reading()
    const state = await stateOf(calls)
    expect(calls.mock.calls).toEqual([['now', false]])
    expect(state.of('now')).toEqual({ recap: WRITTEN, reading: false, error: null })
  })

  it('asks again only once the answer is a minute old', async () => {
    let now = NOW
    const calls = reading()
    const state = new RecapState(1, { recap: calls }, () => now)
    await state.load('now')
    now += FRESH_FOR - 1
    await state.load('now')
    expect(calls).toHaveBeenCalledTimes(1)
    now += 1
    await state.load('now')
    expect(calls).toHaveBeenCalledTimes(2)
  })

  it('writes again when asked to, within the minute too', async () => {
    const calls = reading()
    const state = await stateOf(calls)
    await state.ask('now', true)
    expect(calls.mock.calls).toEqual([
      ['now', false],
      ['now', true],
    ])
  })

  it('keeps the recap and says why when a read fails', async () => {
    const calls = vi.fn((_range: Range, fresh: boolean) => (fresh ? refusal('a recap of now is already being written') : answer(WRITTEN)))
    const state = await stateOf(calls)
    await state.ask('now', true)
    expect(state.of('now')).toEqual({ recap: WRITTEN, reading: false, error: 'a recap of now is already being written' })
  })

  it('says cornercase did not answer when the read went unanswered', async () => {
    const unanswered = () => Promise.resolve({ status: 'error' as const, error: { code: 'unanswered' as const, message: 'x' } })
    const state = await stateOf(unanswered)
    expect(state.of('now').error).toBe('cornercase did not answer.')
  })

  it('asks nothing while a read is running', () => {
    const calls = vi.fn(never)
    const state = new RecapState(1, { recap: calls }, () => NOW)
    void state.load('now')
    void state.ask('now', true)
    expect(calls).toHaveBeenCalledTimes(1)
    expect(state.of('now').reading).toBe(true)
  })

  it('keeps each range apart', async () => {
    const week = recap({ text: '## acme-store\n- shipped.' })
    const calls = vi.fn((range: Range) => answer(range === 'week' ? week : WRITTEN))
    const state = await stateOf(calls)
    await state.load('week')
    expect(state.of('now').recap).toEqual(WRITTEN)
    expect(state.of('week').recap).toEqual(week)
    expect(state.of('yesterday').recap).toBeNull()
  })

  it('counts a recap that carries its own error as answered', async () => {
    const failed = recap({ text: null, error: 'Not logged in' })
    const calls = vi.fn(() => answer(failed))
    const state = await stateOf(calls)
    await state.load('now')
    expect(calls).toHaveBeenCalledTimes(1)
    expect(state.of('now')).toEqual({ recap: failed, reading: false, error: null })
  })
})
