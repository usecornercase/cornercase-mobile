import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import { StartForm, type StartCalls } from '../../lib/startForm.svelte'
import type { Kind } from '../../lib/startLater'
import { StartLater } from '../../lib/startLater.svelte'
import { account, limit } from '../../lib/usageFakes'
import When from './When.svelte'
import whenSource from './When.svelte?raw'

const NOW = new Date(2026, 11, 13, 14, 40).getTime()

const RESET = account({ limits: [limit('session (5h)', 34, new Date(NOW + 130 * 60_000).toISOString())] })

const made = (more: Partial<Pick<StartLater, 'on' | 'repeat' | 'moment' | 'error' | 'at' | 'clock'>> = {}) => {
  const later = new StartLater(new StartForm({} as StartCalls, () => {}), { queueAdd: vi.fn() }, () => {})
  return Object.assign(later, { on: true, ...more })
}

const drawn = (later: StartLater, kind: Kind = 'agent', disabled = false) =>
  render(When, { props: { later, kind, usage: [RESET], disabled, now: NOW } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

const CHIP = /<button class="chip[^"]*" type="button" aria-pressed="(\w+)"( disabled="")?>([^<]*)<\/button>/g

const chipsOf = (body: string) =>
  [...body.matchAll(CHIP)].map(([, pressed, disabled, words]) => {
    const mark = pressed === 'true' ? '*' : disabled === undefined ? ' ' : '-'
    return `${mark}${words}`
  })

const hintOf = (body: string) => body.match(/<p class="hint[^"]*" id="([^"]+)">([^<]*)<\/p>/)

const timingOf = (body: string) =>
  body
    .match(/<div class="actions[^"]*" role="group" aria-label="When">([^]*?)<\/div>/)?.[1]
    .match(/aria-pressed="\w+"[^>]*>\w+/g)
    ?.map((button) => button.replace(/aria-pressed="(\w+)"[^>]*>/, '$1 '))

describe('When', () => {
  it('shows only its label and Now and Later, on Now', () => {
    const body = drawn(made({ on: false }))
    expect(body).toMatch(/<p class="label[^"]*">When<\/p>/)
    expect(timingOf(body)).toEqual(['true Now', 'false Later'])
    expect(chipsOf(body)).toEqual([])
    expect(body).not.toContain('class="hint')
    expect(body).not.toContain('Repeat')
  })

  it('offers the five moments on Later, the first chosen, with its hint and Repeat', () => {
    const body = drawn(made())
    expect(timingOf(body)).toEqual(['false Now', 'true Later'])
    expect(chipsOf(body)).toEqual([
      '*In 2 h',
      ' Tonight 22:00',
      ' When Claude resets',
      ' When a machine is free',
      ' Pick a time…',
    ])
    expect(hintOf(body)?.[2]).toBe('Starts at 16:40.')
    expect(body).toMatch(/<span class="words[^"]*">Repeat<\/span> <span class="note[^"]*">Each run gets its own worktree<\/span>/)
  })

  it('describes the chips with the hint', () => {
    const body = drawn(made())
    const id = hintOf(body)?.[1]
    expect(body).toContain(`role="group" aria-label="When later" aria-describedby="${id}"`)
  })

  it("hints at Claude's reset with the own login's usage", () => {
    expect(hintOf(drawn(made({ moment: 'reset' })))?.[2]).toBe("Claude's 5 h window resets in 2 h 10 min.")
  })

  it('turns the times into repeats and rests the two waits with Repeat', () => {
    const body = drawn(made({ repeat: true, moment: 'reset' }))
    expect(chipsOf(body)).toEqual([
      '*Every 2 h',
      ' Every day 22:00',
      '-When Claude resets',
      '-When a machine is free',
      ' Pick a time…',
    ])
    expect(body).toMatch(/role="switch" checked=""\/>/)
  })

  it.each(['issue', 'flow'] as const)('offers no Repeat for an %s', (kind) => {
    const body = drawn(made({ repeat: true }), kind)
    expect(body).not.toContain('Repeat')
    expect(chipsOf(body)[0]).toMatch(/In 2 h$/)
  })

  it('leaves a flow only the free machine, chosen, and says why', () => {
    const body = drawn(made(), 'flow')
    expect(chipsOf(body)).toEqual([
      '-In 2 h',
      '-Tonight 22:00',
      '-When Claude resets',
      '*When a machine is free',
      '-Pick a time…',
    ])
    expect(hintOf(body)?.[2]).toBe(
      'Starts when a machine has the memory it needs, in its turn. A flow cannot be scheduled for a time.',
    )
  })

  it('asks for a date and a time with Pick a time…', () => {
    const body = drawn(made({ moment: 'pick' }))
    expect(body).toMatch(/>Time<\/label><!--]--> <input[^>]* type="datetime-local"/)
    expect(hintOf(body)?.[2]).toBe('Choose a date and a time.')
  })

  it('leaves the asking to the field s error once it is refused', () => {
    const body = drawn(made({ moment: 'pick', error: 'Choose a date and a time' }))
    expect(body).toMatch(/<p class="error[^"]*" id="[^"]+">Choose a date and a time<\/p>/)
    expect(hintOf(body)?.[2]).toBe('')
  })

  it('asks for a time of day with Repeat', () => {
    const body = drawn(made({ moment: 'pick', repeat: true, clock: '09:00' }))
    expect(body).toMatch(/>Time<\/label><!--]--> <input[^>]* type="time"[^>]* value="09:00"/)
    expect(hintOf(body)?.[2]).toBe("Every day at 09:00, on the machine's clock.")
  })

  it('shows no time field for the other chips', () => {
    expect(drawn(made({ moment: 'tonight' }))).not.toContain('>Time</label>')
  })

  it('rests every control while it sends', () => {
    const body = drawn(made({ moment: 'pick' }), 'agent', true)
    expect(body.match(/<button[^>]*disabled=""/g)).toHaveLength(7)
    expect(body).toMatch(/type="datetime-local"[^>]* disabled=""/)
    expect(body).toMatch(/role="switch" disabled=""\/>/)
  })

  it('rests Now and Later too while it sends, on Now', () => {
    expect(drawn(made({ on: false }), 'agent', true).match(/<button[^>]*disabled=""/g)).toHaveLength(2)
  })

  it.each([
    '.when { display: flex; flex-direction: column; gap: 12px; padding-top: 20px; padding-bottom: 16px; border-top: 1px solid var(--border); }',
    '.chips { display: flex; flex-wrap: wrap; gap: var(--gap); margin-top: 4px; }',
    'min-height: 44px; padding: 0 12px; border: 1px solid var(--edge); border-radius: var(--radius-control);',
    ".chip[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-soft); color: var(--text); font-weight: 500; }",
    '.chip:active { background: var(--selected); }',
    ':global(html.pointing) .chip:not([aria-pressed=\'true\']):not(:disabled):hover { background: var(--hover); }',
    '.chip:disabled { opacity: 0.4; }',
    'ontouchstart={() => {}}',
    'const TICK_MS = 30_000',
  ])('holds %s', (text) => {
    expect(flat(whenSource)).toContain(text)
  })
})
