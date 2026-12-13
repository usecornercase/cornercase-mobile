import { describe, expect, it, vi } from 'vitest'
import type { CommandError, PullRead_Serialize as PullRead, Toast } from './bindings'
import { CLOSED } from './changes.svelte'
import { pullRead } from './pullFakes'
import { PullRequestState, type Calls } from './pullRequest.svelte'

const MACHINE = 1
const WORKSPACE = 2
const BOOT = 'b7'
const NOW = 1_000_000

type Answer = Awaited<ReturnType<Calls['read']>>

const answered = (data: PullRead): Promise<Answer> => Promise.resolve({ status: 'ok', data })

const refused = (message: string, code: CommandError['code'] = 'failed'): Promise<Answer> =>
  Promise.resolve({ status: 'error', error: { code, message } })

const later = () => {
  let answer: (value: Answer) => void = () => {}
  const promise = new Promise<Answer>((resolve) => (answer = resolve))
  return { promise, answer }
}

const asking = (...answers: (() => Promise<Answer>)[]) => {
  const read = vi.fn<Calls['read']>()
  for (const answer of answers) read.mockImplementationOnce(answer)
  const tell = vi.fn<(toast: Toast) => void>()
  let now = NOW
  const pull = new PullRequestState(MACHINE, WORKSPACE, BOOT, { read }, tell, () => now)
  return { pull, read, tell, later: (millis: number) => (now += millis) }
}

describe('the pull request of a workspace', () => {
  it('starts with nothing read and nothing asked', () => {
    const { pull, read } = asking()
    expect([pull.read, pull.loading, pull.failed, pull.askedAt, pull.gone]).toEqual([null, false, null, null, false])
    expect([pull.machine, pull.workspace, pull.boot]).toEqual([MACHINE, WORKSPACE, BOOT])
    expect(read).not.toHaveBeenCalled()
  })

  it('asks for the workspace on the boot, loading until the answer comes', async () => {
    const pending = later()
    const { pull, read } = asking(() => pending.promise)
    const asked = pull.refresh()
    expect(read).toHaveBeenCalledWith(WORKSPACE, BOOT)
    expect(pull.loading).toBe(true)
    pending.answer({ status: 'ok', data: pullRead() })
    await asked
    expect([pull.read, pull.loading, pull.askedAt]).toEqual([pullRead(), false, NOW])
  })

  it('asks nothing more while a read is on its way', async () => {
    const pending = later()
    const { pull, read } = asking(() => pending.promise)
    const asked = pull.refresh()
    await pull.refresh()
    expect(read).toHaveBeenCalledTimes(1)
    pending.answer({ status: 'ok', data: pullRead() })
    await asked
  })

  it('keeps the last answer when a read fails, telling its reason', async () => {
    const reason = 'gh is not logged in: run gh auth login'
    const { pull, tell, later: wait } = asking(
      () => answered(pullRead()),
      () => refused(reason),
    )
    await pull.refresh()
    wait(5000)
    await pull.refresh()
    expect([pull.read, pull.failed, pull.askedAt, pull.loading]).toEqual([pullRead(), reason, NOW, false])
    expect(tell).toHaveBeenCalledExactlyOnceWith({ level: 'error', message: reason })
  })

  it('forgets the failure once a read answers again, dated by it', async () => {
    const { pull, later: wait } = asking(
      () => refused('offline'),
      () => answered(pullRead(null)),
    )
    await pull.refresh()
    wait(5000)
    await pull.refresh()
    expect([pull.read, pull.failed, pull.askedAt]).toEqual([pullRead(null), null, NOW + 5000])
  })

  it('calls a call that throws a failure', async () => {
    const { pull, tell } = asking(() => Promise.reject(new Error('the bridge broke')))
    await pull.refresh()
    expect(pull.failed).toBe('the bridge broke')
    expect(tell).toHaveBeenCalledWith({ level: 'error', message: 'the bridge broke' })
  })

  it.each([
    ['a stale boot', 'stale boot', 'stale_boot'],
    ['an unknown workspace', `there is no workspace ${WORKSPACE}; \`cornercase status\` lists them`, 'failed'],
  ] as const)('is gone after %s, said once and asked no more', async (_, message, code) => {
    const { pull, read, tell } = asking(() => refused(message, code))
    await pull.refresh()
    await pull.refresh()
    expect([pull.gone, pull.failed]).toEqual([true, null])
    expect(tell).toHaveBeenCalledExactlyOnceWith({ level: 'info', message: CLOSED })
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('drops an answer that comes after it stopped', async () => {
    const pending = later()
    const { pull } = asking(() => pending.promise)
    const asked = pull.refresh()
    pull.stop()
    pending.answer({ status: 'ok', data: pullRead() })
    await asked
    expect([pull.read, pull.askedAt]).toEqual([null, null])
  })

  it('asks nothing once stopped', async () => {
    const { pull, read } = asking()
    pull.stop()
    await pull.refresh()
    expect(read).not.toHaveBeenCalled()
  })
})
