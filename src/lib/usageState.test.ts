import { describe, expect, it, vi } from 'vitest'
import { FRESH_FOR, UsageState } from './usage.svelte'
import { CODEX, NOW, PERSONAL, WORK, answer, never, refusal, stateOf, usage } from './usageFakes'

const CACHED = usage([WORK])
const FRESH = usage([WORK, PERSONAL, CODEX])

const reading = () => vi.fn((_every: boolean, cached: boolean) => answer(cached ? CACHED : FRESH))

describe('UsageState', () => {
  it('shows nothing and reads nothing before a load', () => {
    const state = new UsageState(1, { usage: reading() })
    expect(state.of('machine')).toEqual({ usage: null, reading: false, error: null })
    expect(state.accounts).toEqual([])
  })

  it('shows the cached answer at once, then the fresh one', async () => {
    let fresh: (value: Awaited<ReturnType<typeof answer<typeof FRESH>>>) => void = () => {}
    const calls = vi.fn((_every: boolean, cached: boolean) =>
      cached ? answer(CACHED) : new Promise<{ status: 'ok'; data: typeof FRESH }>((resolve) => (fresh = resolve)),
    )
    const state = new UsageState(1, { usage: calls }, () => NOW)
    const loading = state.load('machine')
    await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(2))
    expect(state.of('machine')).toEqual({ usage: CACHED, reading: true, error: null })
    fresh({ status: 'ok', data: FRESH })
    await loading
    expect(state.of('machine')).toEqual({ usage: FRESH, reading: false, error: null })
    expect(state.accounts).toEqual(FRESH.accounts)
    expect(calls.mock.calls).toEqual([
      [false, true],
      [false, false],
    ])
  })

  it('says nothing when the cached read fails', async () => {
    const state = await stateOf((_every, cached) => (cached ? refusal('no cache') : answer(FRESH)))
    expect(state.of('machine')).toEqual({ usage: FRESH, reading: false, error: null })
  })

  it('keeps what it showed and says why when the fresh read fails', async () => {
    const state = await stateOf((_every, cached) => (cached ? answer(CACHED) : refusal('codex did not answer')))
    expect(state.of('machine')).toEqual({ usage: CACHED, reading: false, error: 'codex did not answer' })
  })

  it('asks again within a minute only when told to', async () => {
    let now = NOW
    const calls = reading()
    const state = new UsageState(1, { usage: calls }, () => now)
    await state.load('machine')
    now += FRESH_FOR - 1
    await state.load('machine')
    expect(calls).toHaveBeenCalledTimes(2)
    await state.retry('machine')
    expect(calls).toHaveBeenCalledTimes(3)
    expect(calls).toHaveBeenLastCalledWith(false, false)
    now += FRESH_FOR
    await state.load('machine')
    expect(calls).toHaveBeenCalledTimes(4)
  })

  it('asks again after a fresh read that failed', async () => {
    const calls = vi.fn((_every: boolean, cached: boolean) => (cached ? answer(CACHED) : refusal('down')))
    const state = new UsageState(1, { usage: calls }, () => NOW)
    await state.load('machine')
    await state.load('machine')
    expect(calls.mock.calls.filter(([, cached]) => !cached)).toHaveLength(2)
  })

  it('asks once for two loads at once', async () => {
    const calls = vi.fn(never)
    const state = new UsageState(1, { usage: calls })
    void state.load('machine')
    void state.load('machine')
    await Promise.resolve()
    expect(calls).toHaveBeenCalledTimes(1)
    expect(state.of('machine').reading).toBe(true)
  })

  it('keeps every machine apart and asks for it', async () => {
    const calls = reading()
    const state = await stateOf(calls, true)
    expect(calls.mock.calls).toEqual([
      [true, true],
      [true, false],
    ])
    expect(state.of('every').usage).toEqual(FRESH)
    expect(state.of('machine').usage).toBeNull()
    expect(state.accounts).toEqual([])
  })
})
