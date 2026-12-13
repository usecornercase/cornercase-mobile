import { describe, expect, it, vi } from 'vitest'
import type { CommandError, ContextUse_Serialize as ContextUse } from './bindings'
import { contextUse } from './contextFakes'
import { ContextState, type ContextCalls } from './contextUse.svelte'

const PANE = 4
const BOOT = 'b7'
const NOW = 1_000_000

type Answer = Awaited<ReturnType<ContextCalls['read']>>

const answered = (data: ContextUse): Promise<Answer> => Promise.resolve({ status: 'ok', data })

const refused = (message: string, code: CommandError['code'] = 'failed'): Promise<Answer> =>
  Promise.resolve({ status: 'error', error: { code, message } })

const later = () => {
  let answer: (value: Answer) => void = () => {}
  const promise = new Promise<Answer>((resolve) => (answer = resolve))
  return { promise, answer }
}

const asking = (...answers: (() => Promise<Answer>)[]) => {
  const read = vi.fn<ContextCalls['read']>()
  for (const answer of answers) read.mockImplementationOnce(answer)
  const context = new ContextState(PANE, { read }, () => NOW)
  return { context, read }
}

const CACHED = contextUse({ age: 600, breakdown: null })
const FRESH = contextUse({ age: 0 })

describe('the context use of an agent', () => {
  it('starts with nothing read and nothing asked', () => {
    const { context, read } = asking()
    expect([context.pane, context.use, context.readAt, context.loading, context.failed]).toEqual([
      PANE,
      null,
      null,
      false,
      null,
    ])
    expect(read).not.toHaveBeenCalled()
  })

  it('asks the cached read first, then a fresh one', async () => {
    const { context, read } = asking(() => answered(CACHED), () => answered(FRESH))
    await context.ask(BOOT)
    expect(read.mock.calls).toEqual([
      [PANE, BOOT, true],
      [PANE, BOOT, false],
    ])
    expect([context.use, context.readAt]).toEqual([FRESH, NOW])
  })

  it('asks only a fresh read once something is shown', async () => {
    const { context, read } = asking(() => answered(CACHED), () => answered(FRESH), () => answered(FRESH))
    await context.ask(BOOT)
    await context.ask(BOOT)
    expect(read.mock.calls.at(-1)).toEqual([PANE, BOOT, false])
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('asks nothing more while a read is on its way, loading only until it ends', async () => {
    const pending = later()
    const { context, read } = asking(() => pending.promise, () => answered(FRESH))
    const asked = context.ask(BOOT)
    expect(context.loading).toBe(true)
    await context.ask(BOOT)
    expect(read).toHaveBeenCalledTimes(1)
    pending.answer({ status: 'ok', data: CACHED })
    await asked
    expect([read.mock.calls.length, context.loading]).toEqual([2, false])
  })

  it('dates the read by its age, and keeps the date of an answer without one', async () => {
    const { context } = asking(() => answered(CACHED), () => answered(contextUse({ age: null })))
    await context.ask(BOOT)
    expect(context.readAt).toBe(NOW - 600_000)
  })

  it('ignores a cached read that failed', async () => {
    const { context } = asking(() => refused('no cache'), () => answered(FRESH))
    await context.ask(BOOT)
    expect([context.use, context.failed]).toEqual([FRESH, null])
  })

  it('keeps the last numbers and says why a fresh read failed', async () => {
    const { context } = asking(() => answered(CACHED), () => refused('pane 4 runs no agent cornercase reads'))
    await context.ask(BOOT)
    expect([context.use, context.readAt, context.failed]).toEqual([
      CACHED,
      NOW - 600_000,
      'pane 4 runs no agent cornercase reads',
    ])
  })

  it('says why a call that threw failed, and clears it on the next ask', async () => {
    const { context } = asking(
      () => answered(CACHED),
      () => Promise.reject(new Error('the bridge is gone')),
      () => answered(FRESH),
    )
    await context.ask(BOOT)
    expect(context.failed).toBe('the bridge is gone')
    const again = context.ask(BOOT)
    expect(context.failed).toBeNull()
    await again
    expect([context.use, context.failed]).toEqual([FRESH, null])
  })
})
