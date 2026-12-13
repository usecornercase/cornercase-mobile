import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { ConnectionView_Serialize } from '../../lib/bindings'
import { RESTING } from '../../lib/backSwipe'
import type { Nav } from '../../lib/layout.svelte'
import type { UsageState } from '../../lib/usage.svelte'
import { readOf } from '../../lib/usageFakes'
import SideMenu from './SideMenu.svelte'
import sideSource from './SideMenu.svelte?raw'

const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://192.168.1.20:7000/' }

const side = (nav: Nav, popup: boolean, usage: UsageState | null = null, open = false, unread = 0) =>
  render(SideMenu, {
    props: {
      nav,
      open,
      pull: RESTING,
      popup,
      machineName: 'Studio',
      demo: false,
      connection: CONNECTED,
      agents: null,
      todos: 0,
      unread,
      current: 'agents',
      failed: 0,
      usage,
      onclose: () => {},
      ontoggle: () => {},
      onmachines: () => {},
      onentry: () => {},
      onall: () => {},
    },
  }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

const DRAWER = /<div class="layer svelte-[\w-]+">/
const COLUMN = /<div class="column svelte-[\w-]+/
const RAIL = /<button class="machine svelte-[\w-]+"/
const CARD = /<button class="card svelte-[\w-]+"/

describe('SideMenu', () => {
  it('is only the drawer in one pane, with the machine card and the usage footer', async () => {
    const body = side('drawer', true, await readOf())
    expect(body).toMatch(DRAWER)
    expect(body).not.toMatch(COLUMN)
    expect(body).toMatch(/role="dialog" aria-modal="true" aria-label="Menu" tabindex="-1"><button class="card/)
    expect(body).toMatch(/<section class="usage svelte-[\w-]+" aria-label="Usage">/)
  })

  it('is the folded column with the rail and the ring, and the drawer it opens, where the sidebar does not fit', async () => {
    const body = side('rail', true, await readOf())
    expect(body).toMatch(/^<!--\[--><!--\[0?--><div class="column svelte-[\w-]+ folded">/)
    expect(body).toMatch(RAIL)
    expect(body).toMatch(/<button class="ring waiting svelte-[\w-]+"/)
    expect(body).toMatch(DRAWER)
    expect(body).toMatch(
      /<button class="fold svelte-[\w-]+" type="button" aria-label="Menu" aria-haspopup="dialog" aria-expanded="false"><svg[^>]*width="20"[^]*?<rect x="3" y="3" width="18" height="18" rx="2"><\/rect>/,
    )
  })

  it('says the drawer is expanded while it is open over the rail', () => {
    expect(side('rail', true, null, true)).toMatch(/aria-haspopup="dialog" aria-expanded="true"/)
  })

  it('is the folded column alone when the person folded the sidebar', () => {
    const body = side('rail', false)
    expect(body).toMatch(/<div class="column svelte-[\w-]+ folded">/)
    expect(body).not.toMatch(DRAWER)
    expect(body).toMatch(/<button class="fold svelte-[\w-]+" type="button" aria-label="Menu" aria-expanded="false">/)
  })

  it('is the sidebar with the card, the entries and the usage footer, and no drawer', async () => {
    const body = side('sidebar', false, await readOf())
    expect(body).toMatch(/^<!--\[--><!--\[0?--><div class="column svelte-[\w-]+">/)
    expect(body).toMatch(CARD)
    expect(body).not.toMatch(RAIL)
    expect(body).toMatch(/<section class="usage svelte-[\w-]+" aria-label="Usage">/)
    expect(body).not.toMatch(DRAWER)
    expect(body).toMatch(/<button class="fold svelte-[\w-]+" type="button" aria-label="Menu" aria-expanded="true">/)
  })

  it.each<Nav>(['rail', 'sidebar'])('draws no usage in the %s before the machine is read', (nav) => {
    expect(side(nav, false)).not.toMatch(/class="(ring|usage)/)
  })

  it('anchors the picker to the card or the dot in the column, and centres it from the drawer', () => {
    const source = flat(sideSource)
    expect(source).toContain('{@render menu((card) => card)}')
    expect(source).toContain('{@render menu(() => null)}')
    expect(source).toContain('onmachines={(card) => onmachines(from(card))}')
    expect(source).toContain('<Rail {machineName} {demo} {connection} {agents} {todos} {unread} {current} {failed} {onmachines} {onentry} />')
    expect(source).toContain('<Drawer {open} {pull} label="Menu" bind:width {onclose}>')
  })

  it('hands the bots with news to the menu and to the rail', () => {
    expect(side('sidebar', false, null, false, 2)).toMatch(/<span class="note svelte-[\w-]+" aria-hidden="true">2 new<\/span>/)
    expect(side('rail', false, null, false, 2)).toContain('<span class="spoken">, 2 bots with new messages</span>')
    expect(side('sidebar', false)).not.toContain('new</span>')
    expect(flat(sideSource)).toContain('{todos} {unread} {current} {failed} onmachines={(card) => onmachines(from(card))}')
  })

  it('follows the keyboard as the side does', () => {
    const source = flat(sideSource)
    expect(source).toContain('const keyboard = new Keyboard(globalThis) $effect(() => keyboard.watch())')
    expect(source).toContain(
      'style:top={keyboard.covered ? `${keyboard.offset}px` : undefined} style:height={keyboard.covered ? `${keyboard.height}px` : undefined}',
    )
  })

  it('toggles from its button', () => {
    expect(flat(sideSource)).toContain('onclick={ontoggle} ontouchstart={() => {}}')
  })

  it.each([
    '.column { position: fixed; top: 0; bottom: 0; left: 0; z-index: 2; box-sizing: border-box; display: flex; flex-direction: column; width: var(--nav);',
    'padding: env(safe-area-inset-top) var(--inset) calc(env(safe-area-inset-bottom) + var(--inset)) calc(env(safe-area-inset-left) + var(--inset));',
    'overflow-y: auto; overscroll-behavior: contain; border-right: 1px solid var(--border); background: var(--menu); }',
    '.column.folded { align-items: center; padding-right: 0; padding-left: env(safe-area-inset-left); }',
    'align-self: flex-end; width: 44px; height: 44px; margin-bottom: var(--gap);',
    'border-radius: var(--radius-control); background: none; color: var(--accent);',
    '.folded .fold { align-self: center; }',
    '.fold:active { background: var(--hover); }',
    ':global(html.pointing) .fold:hover { background: var(--hover); }',
  ])('holds %s', (text) => {
    expect(flat(sideSource)).toContain(text)
  })
})
