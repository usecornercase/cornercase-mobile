import { describe, expect, it, vi } from 'vitest'
import type { CommandError, Shown_Serialize as Shown } from './bindings'
import { Scheduling } from './scheduled.svelte'
import { entry, seconds } from './scheduledFakes'
import { RunState } from './scheduledRun.svelte'
import type { Told } from './toasts'

type Answered<T> = { status: 'ok'; data: T } | { status: 'error'; error: CommandError }

const ok = <T>(data: T): Promise<Answered<T>> => Promise.resolve({ status: 'ok', data })

const refused = <T>(code: CommandError['code'], message: string): Promise<Answered<T>> =>
  Promise.resolve({ status: 'error', error: { code, message } })

const later = <T>() => {
  let settle: (answer: Answered<T>) => void = () => {}
  const answer = new Promise<Answered<T>>((resolve) => (settle = resolve))
  return { answer, settle }
}

const calls = (run = () => ok(null)) => ({
  queueRun: vi.fn((_id: number) => run()),
  queuePause: vi.fn((_id: number) => ok(null)),
  queueResume: vi.fn((_id: number) => ok(null)),
})

const scheduling = (made = calls()) => {
  const told: Told[] = []
  return { state: new Scheduling(made, (toast) => told.push(toast)), made, told }
}

const ROUTINE = entry(9, { repeat: 'day 03:00' })

const FAILED_RUN = entry(11, { state: 'failed', routine: 9, started: seconds(13, 3) })

const FAILED = entry(5, { state: 'failed' })

describe('Scheduling', () => {
  it('runs the routine of a failed run', async () => {
    const { state, made } = scheduling()
    await state.run(FAILED_RUN, [ROUTINE, FAILED_RUN])
    expect(made.queueRun.mock.calls).toEqual([[9]])
  })

  it('runs a failed one-off entry itself', async () => {
    const { state, made } = scheduling()
    await state.run(FAILED, [FAILED])
    expect(made.queueRun.mock.calls).toEqual([[5]])
  })

  it('sends nothing for an entry that cannot run', async () => {
    const { state, made } = scheduling()
    await state.run(FAILED_RUN, [FAILED_RUN])
    expect(made.queueRun).not.toHaveBeenCalled()
    expect(state.busy(11)).toBe(false)
  })

  it('stays busy after a run went well until the next list arrives', async () => {
    const { state } = scheduling()
    await state.run(FAILED, [FAILED])
    expect(state.busy(5)).toBe(true)
    state.seen()
    expect(state.busy(5)).toBe(false)
  })

  it('frees the entry at once when a list arrived while the run was asked', async () => {
    const pending = later<null>()
    const { state } = scheduling(calls(() => pending.answer))
    const running = state.run(FAILED, [FAILED])
    expect(state.busy(5)).toBe(true)
    state.seen()
    expect(state.busy(5)).toBe(true)
    pending.settle({ status: 'ok', data: null })
    await running
    expect(state.busy(5)).toBe(false)
  })

  it('frees the entry and says why when cornercase refuses', async () => {
    const { state, told } = scheduling(calls(() => refused('failed', 'there is no queue entry 5')))
    await state.run(FAILED, [FAILED])
    expect(state.busy(5)).toBe(false)
    expect(told).toEqual([{ level: 'error', message: 'there is no queue entry 5' }])
  })

  it('says cornercase did not answer when the answer is lost', async () => {
    const { state, told } = scheduling(calls(() => refused('unanswered', 'the request may have reached the server')))
    await state.run(FAILED, [FAILED])
    expect(told).toEqual([{ level: 'error', message: 'cornercase did not answer.' }])
  })

  it('sends nothing for a second tap while the first is busy', async () => {
    const pending = later<null>()
    const { state, made } = scheduling(calls(() => pending.answer))
    const first = state.run(FAILED, [FAILED])
    await state.run(FAILED, [FAILED])
    pending.settle({ status: 'ok', data: null })
    await first
    expect(made.queueRun).toHaveBeenCalledTimes(1)
  })

  it('pauses a running routine and resumes a paused one', async () => {
    const { state, made } = scheduling()
    await state.pause(ROUTINE)
    state.seen()
    await state.pause({ ...ROUTINE, id: 10, paused: true })
    expect(made.queuePause.mock.calls).toEqual([[9]])
    expect(made.queueResume.mock.calls).toEqual([[10]])
    expect(state.busy(10)).toBe(true)
  })
})

const SHOWN: Shown = { started: seconds(13, 9), result: null, note: 'gone' }

describe('RunState', () => {
  it('reads the run once however often it loads', async () => {
    const queueShow = vi.fn((_id: number) => ok(SHOWN))
    const state = new RunState(1, 37, { queueShow })
    expect(state.shown).toEqual({ run: null, reading: false, error: null })
    await state.load()
    await state.load()
    expect(queueShow.mock.calls).toEqual([[37]])
    expect(state.shown).toEqual({ run: SHOWN, reading: false, error: null })
    expect([state.machine, state.id]).toEqual([1, 37])
  })

  it('says why the read failed and reads again when told to', async () => {
    const queueShow = vi.fn().mockReturnValueOnce(refused('failed', 'no such entry')).mockReturnValue(ok(SHOWN))
    const state = new RunState(1, 37, { queueShow })
    await state.load()
    expect(state.shown).toEqual({ run: null, reading: false, error: 'no such entry' })
    await state.retry()
    expect(state.shown).toEqual({ run: SHOWN, reading: false, error: null })
  })

  it('shows that it reads while the answer is on its way, and asks once', async () => {
    const pending = later<Shown>()
    const queueShow = vi.fn((_id: number) => pending.answer)
    const state = new RunState(1, 37, { queueShow })
    const loading = state.load()
    expect(state.shown.reading).toBe(true)
    await state.retry()
    pending.settle({ status: 'ok', data: SHOWN })
    await loading
    expect(queueShow).toHaveBeenCalledTimes(1)
  })

  it('drops an answer that comes after it stopped', async () => {
    const pending = later<Shown>()
    const state = new RunState(1, 37, { queueShow: () => pending.answer })
    const loading = state.load()
    state.stop()
    pending.settle({ status: 'ok', data: SHOWN })
    await loading
    expect(state.shown).toEqual({ run: null, reading: true, error: null })
    await state.retry()
    expect(state.shown.run).toBeNull()
  })
})
