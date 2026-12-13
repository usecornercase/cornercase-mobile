import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { UsageState } from '../../lib/usage.svelte'
import { MOCKUP, account, answer, limit, never, refusal, stateOf, usage } from '../../lib/usageFakes'
import UsageFooter from './UsageFooter.svelte'
import footerSource from './UsageFooter.svelte?raw'

const footer = (state: UsageState) => render(UsageFooter, { props: { usage: state, onall: () => {} } }).body

const read = (accounts = MOCKUP) => stateOf(() => answer(usage(accounts)))

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('UsageFooter', () => {
  it('is a section named Usage with its head and All limits, a button with its chevron', async () => {
    const body = footer(await read())
    expect(body).toMatch(/^<!--\[--><section class="usage svelte-[\w-]+" aria-label="Usage"><div class="head svelte-[\w-]+">/)
    expect(body).toMatch(/<span class="title svelte-[\w-]+">Usage<\/span>/)
    expect(body).toMatch(/<button class="all svelte-[\w-]+" type="button">All limits<svg[^>]*width="14"[^]*?<path d="m9 18 6-6-6-6">/)
    expect(flat(footerSource)).toContain('onclick={onall} ontouchstart={() => {}}')
  })

  it('lists the mockup: each account with its closest limit and a meter', async () => {
    const body = footer(await read())
    const values = [...body.matchAll(/<span class="value svelte-[\w-]+">([^<]+)<\/span>/g)].map((found) => found[1])
    expect(values).toEqual(['81% week', '19% week', '22% 5 h'])
    expect(body).toContain('Claude · personal')
    expect(body.match(/<span class="meter svelte-[\w-]+" aria-hidden="true">/g)).toHaveLength(3)
  })

  it('marks the active account with the green dot and says so, and colours each line by its severity', async () => {
    const body = footer(await read())
    expect(body).toMatch(
      /<li class="line waiting svelte-[\w-]+"><span class="row svelte-[\w-]+"><span class="name svelte-[\w-]+"><!--\[0?--><span class="dot done svelte-[\w-]+"><\/span><!--\]--> Claude · work <!--\[0?--><span class="spoken">, agents start with it<\/span>/,
    )
    expect(body.match(/class="dot done/g)).toHaveLength(1)
    expect(body.match(/class="line waiting svelte-[\w-]+"/g)).toHaveLength(1)
    expect(body.match(/class="line done svelte-[\w-]+"/g)).toHaveLength(2)
    expect(body.match(/<span class="fill svelte-[\w-]+ waiting"/g)).toHaveLength(1)
    expect(body.match(/<span class="fill svelte-[\w-]+ done"/g)).toHaveLength(2)
  })

  it('turns a critical line red, its value and its meter', async () => {
    const body = footer(await read([account({ limits: [limit('week', 50, null, 'critical')] })]))
    expect(body).toMatch(/<li class="line failed svelte-[\w-]+">/)
    expect(body).toMatch(/<span class="fill svelte-[\w-]+ failed"/)
  })

  it('leaves out the accounts without limits', async () => {
    const body = footer(await read([account({ error: 'could not run claude' }), MOCKUP[2]]))
    expect(body).not.toContain('Claude')
    expect(body).toContain('22% 5 h')
  })

  it('says it reads while nothing is shown', () => {
    const state = new UsageState(1, { usage: never })
    void state.load('machine')
    expect(footer(state)).toMatch(/<p class="note svelte-[\w-]+"><span class="spinner[^]*Reading the limits…<\/p>/)
  })

  it('shows only its head before any read', () => {
    expect(footer(new UsageState(1, { usage: never }))).not.toMatch(/<ul|<p /)
  })

  it('says why the read failed, or that there is nothing to show', async () => {
    expect(footer(await stateOf(() => refusal('cornercase did not answer.')))).toMatch(
      /<p class="note svelte-[\w-]+">cornercase did not answer.<\/p>/,
    )
    expect(footer(await read([]))).toMatch(/<p class="note svelte-[\w-]+">No plan limits to show<\/p>/)
  })

  it.each([
    '.usage { margin-top: auto; padding: var(--inset-wide) var(--inset) 0; }',
    '.title { color: var(--muted); font-size: 13px; font-weight: 600; }',
    'min-height: 44px;',
    'color: var(--accent);',
    '.all:active { opacity: 0.7; }',
    ':global(html.pointing) .all:hover:not(:active) { opacity: 0.85; }',
    'gap: 12px;',
    'margin-bottom: 6px; color: var(--soft); font-size: 14px;',
    '.waiting .value { color: var(--waiting); }',
    '.failed .value { color: var(--failed); }',
  ])('holds %s', (piece) => {
    expect(flat(footerSource)).toContain(piece)
  })
})
