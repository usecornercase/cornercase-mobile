import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
import { row } from '../../lib/chatFakes'
import { Scheduling } from '../../lib/scheduled.svelte'
import { NOW, SAMPLE, entry, seconds } from '../../lib/scheduledFakes'
import type { Entry } from '../../lib/scheduled'
import Scheduled from './Scheduled.svelte'
import scheduledSource from './Scheduled.svelte?raw'
import rowSource from './EntryRow.svelte?raw'
import sheetSource from './RoutineSheet.svelte?raw'

const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://mac:7000' }

const idle = () => Promise.resolve({ status: 'ok' as const, data: null })

const scheduling = () => new Scheduling({ queueRun: idle, queuePause: idle, queueResume: idle }, () => {})

const screen = (
  entries: Entry[] | null = SAMPLE,
  connection: ConnectionView_Serialize = CONNECTED,
  agents: AgentRow[] | null = [],
  state: Scheduling | null = scheduling(),
) =>
  render(Scheduled, {
    props: { entries, agents, connection, scheduling: state, now: NOW, onopen: () => {}, onrun: () => {} },
  }).body

const text = (body: string) =>
  body
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const flat = (source: string) => source.replace(/\s+/g, ' ')

const sectionsOf = (body: string) => [...body.matchAll(/<h2 class="section[^"]*">([^<]+)<\/h2>/g)].map((m) => m[1])

describe('Scheduled', () => {
  it('heads the screen and lists the four sections of the sample in order', () => {
    const body = screen()
    expect(body).toMatch(/<h1 class="heading svelte-[\w-]+">Scheduled<\/h1>/)
    expect(sectionsOf(body)).toEqual(['Failed', 'Next', 'Routines', 'Started today'])
  })

  it('reads every row of the sample as the mockup does', () => {
    expect(text(screen())).toBe(
      [
        'Scheduled Failed Nightly dependency bump acme-store · 03:00 · npm ci failed Run now',
        'Next #212 Coupon codes ignore case acme-store · claude Today 22:00',
        'Rewrite the receipts in MJML flow acme-store · classic When a machine is free · 2nd',
        'Routines Nightly dependency bump acme-store · daily 03:00 Tomorrow 03:00',
        'Triage new issues acme-store · weekdays 09:00 Tomorrow 09:00',
        'Weekly dependency audit weather-kit · Mondays 09:00 Paused',
        'Started today Triage new issues 09:00 · finished, workspace removed Open',
      ].join(' '),
    )
  })

  it('reads the status of a started run from its agent on the board', () => {
    const started = entry(40, { label: 'Fix it', state: 'started', started: seconds(13, 10), pane: 7 })
    expect(text(screen([started], CONNECTED, [row(7, 'working')]))).toBe(
      'Scheduled Started today Fix it 10:00 · working Open',
    )
  })

  it('leaves out a section without rows', () => {
    expect(sectionsOf(screen([SAMPLE[2]]))).toEqual(['Next'])
  })

  it('waits with the mark before the entries are known, pulsing while it connects', () => {
    const body = screen(null, { state: 'connecting' })
    expect(body).toMatch(/<div class="waiting svelte-[\w-]+">/)
    expect(body).toMatch(/pulsing/)
    expect(body).not.toContain('Nothing scheduled.')
  })

  it('says so when nothing is scheduled', () => {
    expect(screen([])).toMatch(/<p class="empty svelte-[\w-]+">Nothing scheduled\.<\/p>/)
    expect(screen([entry(1, { state: 'started', started: seconds(12, 9) })])).toContain('Nothing scheduled.')
  })

  it('offers no Run now for a failed run whose routine is gone', () => {
    expect(screen([SAMPLE[1]])).not.toContain('Run now')
  })

  it('shows Run now busy while it runs', async () => {
    const pending = new Promise<{ status: 'ok'; data: null }>(() => {})
    const state = new Scheduling({ queueRun: () => pending, queuePause: idle, queueResume: idle }, () => {})
    void state.run(SAMPLE[1], SAMPLE)
    await vi.waitFor(() => expect(state.busy(31)).toBe(true))
    expect(screen(SAMPLE, CONNECTED, [], state)).toMatch(/<button class="button plain[^"]*busy"[^>]*disabled[^>]*aria-busy="true"/)
  })

  it('rests Run now while not connected, and keeps the last entries', () => {
    const body = screen(SAMPLE, { state: 'offline' })
    expect(body).toMatch(/<button class="button plain[^"]*resting"[^>]*disabled[^>]*aria-disabled="true"/)
    expect(body).toContain('Nightly dependency bump')
  })

  it('draws the flow chip only on a flow', () => {
    expect(screen().match(/class="chip/g)).toHaveLength(1)
    expect(screen()).toMatch(/<span class="chip svelte-[\w-]+">flow<\/span><!--\]--><span class="text">acme-store · classic<\/span>/)
  })

  it('marks the failed emblem in red and the others by what the entry waits for', () => {
    const body = screen()
    expect(body.match(/class="emblem svelte-[\w-]+ failed"/g)).toHaveLength(1)
    expect(body).toMatch(/<span class="emblem svelte-[\w-]+" aria-hidden="true"><svg[^>]*width="18"[^]*?<circle cx="12" cy="12" r="10">/)
    expect(body).toMatch(/<span class="emblem svelte-[\w-]+" aria-hidden="true"><svg[^>]*width="18"[^]*?<rect x="2" y="2" width="20" height="8" rx="2">/)
  })

  it('tells readers that a routine opens a dialog, and no other row', () => {
    const body = screen()
    expect(body.match(/aria-haspopup="dialog"/g)).toHaveLength(3)
    expect(body).toMatch(/<button class="row svelte-[\w-]+" type="button" aria-haspopup="dialog">(<!--[^>]*-->)*<span class="emblem[^]*?Nightly dependency bump<\/span> <span class="sub[^]*?daily 03:00/)
  })

  it('puts the dot of a started run in the emblems\' column, so its title lines up with the others', () => {
    expect(flat(rowSource)).toContain('.mark { display: flex; flex: none; justify-content: center; width: 30px; }')
    expect(flat(rowSource)).toContain('.dense .mark { width: 14px; margin-right: calc(var(--inset-wide) - var(--inset)); }')
  })

  it("keeps the board's sizes on a dense row, as an agent's row", () => {
    expect(flat(rowSource)).toContain('.dense .title { font-size: inherit; }')
    expect(flat(rowSource)).toContain(
      '.dense .right { display: block; min-width: 0; max-width: none; overflow: hidden; font-size: 13px; white-space: nowrap; }',
    )
  })

  it('opens the agent of a started run while it is on the board, else its result', () => {
    expect(flat(scheduledSource)).toContain('const open = (entry: Entry) => (entry.pane === null ? onrun(entry) : onopen(entry.pane))')
  })

  it('asks the sheet to pause or resume a routine and closes it at once', () => {
    expect(flat(scheduledSource)).toContain('onclick={(anchor) => (asking = { id: entry.id, anchor })}')
    expect(flat(scheduledSource)).toContain('const toggle = (chosen: Entry) => { asking = null void scheduling?.pause(chosen) }')
    expect(flat(sheetSource)).toContain(
      "<Button tone=\"primary\" {resting} onclick={onconfirm}>{routine.paused ? 'Resume' : 'Pause'}</Button>",
    )
  })

  it.each([
    '.section { margin: calc(2 * var(--inset)) 0 var(--gap); color: var(--muted); font-size: 13px; font-weight: 600; }',
    '.heading + .section { margin-top: 0; }',
    '.section.failed { color: var(--failed); }',
    '.open { color: var(--accent); font-size: 17px; }',
    'padding: calc(var(--below) + var(--inset)) var(--gutter) var(--inset-wide);',
  ])('holds %s', (css) => {
    expect(flat(scheduledSource)).toContain(css)
  })

  it.each([
    'width: 30px; height: 30px; border: 1px solid var(--border); border-radius: var(--radius-control); background: var(--panel); color: var(--soft);',
    '.emblem.failed { border-color: color-mix(in srgb, var(--failed) 35%, transparent); color: var(--failed); }',
    'padding: 0 6px; border-radius: var(--radius-chip); background: var(--selected); color: var(--soft); font-size: 12px;',
    'max-width: 45%; color: var(--muted); font-size: 14px; font-variant-numeric: tabular-nums;',
  ])('draws its rows with %s', (css) => {
    expect(flat(rowSource)).toContain(css)
  })
})
