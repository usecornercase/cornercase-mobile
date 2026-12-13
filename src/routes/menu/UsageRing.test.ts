import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { UsageState } from '../../lib/usage.svelte'
import { account, limit, never, readOf as read } from '../../lib/usageFakes'
import UsageRing from './UsageRing.svelte'
import ringSource from './UsageRing.svelte?raw'

const ring = (state: UsageState) => render(UsageRing, { props: { usage: state, onall: () => {} } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('UsageRing', () => {
  it('draws nothing before the limits are read', () => {
    expect(ring(new UsageState(1, { usage: never }))).not.toContain('<button')
  })

  it('draws nothing with no account with limits', async () => {
    expect(ring(await read([account({ error: 'could not run claude' })]))).not.toContain('<button')
  })

  it('is a button with the highest usage of the mockup, in the colour of its severity, named for readers', async () => {
    const body = ring(await read())
    expect(body).toMatch(
      /<button class="ring waiting svelte-[\w-]+" type="button" aria-label="Usage, Claude · work 81% week"><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">/,
    )
    expect(body).toContain('stroke-dasharray="81 100" transform="rotate(-90 14 14)"')
    expect(body).toMatch(/<span class="value svelte-[\w-]+">81%<\/span>/)
  })

  it.each([
    ['normal', 95, 'done'],
    ['warning', 10, 'waiting'],
    ['critical', 79, 'failed'],
  ] as const)('is coloured by a %s window at %i %%, never by its percentage', async (severity, percent, tone) => {
    expect(ring(await read([account({ limits: [limit('week', percent, null, severity)] })]))).toMatch(
      new RegExp(`<button class="ring ${tone} svelte-[\\w-]+" type="button" aria-label="Usage, Claude ${percent}% week">`),
    )
  })

  it('stops the arc at the full circle past 100 %', async () => {
    expect(ring(await read([account({ limits: [limit('week', 130)] })]))).toContain('stroke-dasharray="100 100"')
  })

  it('opens all the limits', () => {
    expect(flat(ringSource)).toContain('onclick={onall} ontouchstart={() => {}}')
  })

  it('is never blue', () => {
    expect(flat(ringSource)).not.toContain('var(--accent)')
  })

  it.each([
    'gap: 6px; min-width: 48px; min-height: 48px; margin-top: auto;',
    '.ring.done { color: var(--done); }',
    '.ring.waiting { color: var(--waiting); }',
    '.ring.failed { color: var(--failed); }',
    '.ring:active { opacity: 0.7; }',
    ':global(html.pointing) .ring:hover:not(:active) { opacity: 0.85; }',
    'circle { fill: none; stroke-width: 3.5; }',
    '.track { stroke: var(--selected); }',
    '.arc { stroke: currentColor; stroke-linecap: round; }',
    '.value { font-size: 11px; font-weight: 700; }',
  ])('holds %s', (text) => {
    expect(flat(ringSource)).toContain(text)
  })
})
