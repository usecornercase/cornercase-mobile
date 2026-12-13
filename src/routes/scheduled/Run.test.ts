import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { CommandError, Shown_Serialize as Shown } from '../../lib/bindings'
import { NOW, seconds } from '../../lib/scheduledFakes'
import { RunState } from '../../lib/scheduledRun.svelte'
import Run from './Run.svelte'
import runSource from './Run.svelte?raw'

type Answered = { status: 'ok'; data: Shown } | { status: 'error'; error: CommandError }

const RESULT = {
  at: seconds(13, 9, 10),
  text: 'Labelled **4 issues**.',
  cut: false,
  agent: 'claude',
  branch: null,
  pull_request: null,
}

const shownWith = async (answer: Answered) => {
  const run = new RunState(1, 37, { queueShow: () => Promise.resolve(answer) })
  await run.load()
  return run
}

const screen = (run: RunState) =>
  render(Run, { props: { run, title: 'Triage new issues', backTo: 'Scheduled', onback: () => {}, now: NOW } }).body

const text = (body: string) =>
  body
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const flat = (source: string) => source.replace(/\s+/g, ' ')

const ok = (data: Shown): Answered => ({ status: 'ok', data })

describe('Run', () => {
  it('names the run in its bar and goes back to the scheduled work', () => {
    const body = screen(new RunState(1, 37, { queueShow: () => new Promise(() => {}) }))
    expect(body).toContain('Triage new issues')
    expect(body).toContain('Scheduled')
  })

  it('says it reads the run before the answer', () => {
    expect(text(screen(new RunState(1, 37, { queueShow: () => new Promise(() => {}) })))).toContain('Reading the run…')
  })

  it('shows the facts and the result as Markdown', async () => {
    const body = screen(await shownWith(ok({ started: seconds(13, 9), result: RESULT, note: null })))
    expect(text(body)).toContain('Started 09:00 Agent claude Labelled 4 issues .')
    expect(body).toMatch(/<strong>(<!--[^>]*-->)*4 issues(<!--[^>]*-->)*<\/strong>/)
    expect(body).not.toContain('The message was cut.')
  })

  it('says when the message was cut', async () => {
    const body = screen(await shownWith(ok({ started: null, result: { ...RESULT, cut: true }, note: null })))
    expect(text(body)).toContain('The message was cut.')
  })

  it('shows the note of a run without a result, or says none was kept', async () => {
    const noted = screen(await shownWith(ok({ started: null, result: null, note: 'the run failed before the agent started' })))
    expect(text(noted)).toContain('the run failed before the agent started')
    const bare = screen(await shownWith(ok({ started: null, result: null, note: null })))
    expect(text(bare)).toContain('No result was kept for this run.')
  })

  it('says why the read failed and offers to try again', async () => {
    const body = screen(await shownWith({ status: 'error', error: { code: 'failed', message: 'no such entry' } }))
    expect(body).toMatch(/<p class="note reason svelte-[\w-]+">no such entry<\/p>/)
    expect(text(body)).toContain('Try again')
    expect(flat(runSource)).toContain('onclick={() => void run.retry()}>Try again</Button>')
  })

  it('lays the run out in a column under a topmost bar', () => {
    expect(flat(runSource)).toContain('<NavBar {backTo} {title} {onback} topmost measure="column" />')
    expect(flat(runSource)).toContain('padding: var(--gap) var(--gutter) 40px;')
  })
})
