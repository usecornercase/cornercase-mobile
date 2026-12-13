import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { RESTING, type Shift } from '../backSwipe'
import Drawer from './Drawer.svelte'
import drawerSource from './Drawer.svelte?raw'

const children = createRawSnippet(() => ({ render: () => '<p>inside</p>' }))

const drawer = (open: boolean, pull: Shift = RESTING, width = 300) =>
  render(Drawer, { props: { open, pull, label: 'Menu', width, onclose: () => {}, children } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('Drawer', () => {
  it('is a hidden modal dialog named by its label while closed, over a veil that is no target for VoiceOver', () => {
    expect(drawer(false)).toMatch(
      /^<!--\[--><div class="layer svelte-[\w-]+"><button class="scrim svelte-[\w-]+" type="button" tabindex="-1" aria-hidden="true"><\/button> <div class="panel svelte-[\w-]+" role="dialog" aria-modal="true" aria-label="Menu" tabindex="-1"><p>inside<\/p><!----><\/div><\/div>/,
    )
  })

  it('shows and opens the layer and the panel while open, with no transform of its own', () => {
    const body = drawer(true)
    expect(body).toMatch(/<div class="layer svelte-[\w-]+ shown open">/)
    expect(body).toMatch(/<div class="panel svelte-[\w-]+ open"/)
    expect(body).not.toContain('style=')
  })

  it('follows the finger while dragged from the edge, with no transition', () => {
    const body = drawer(false, { x: 120, eased: false })
    expect(body).toMatch(/<div class="layer svelte-[\w-]+ shown">/)
    expect(body).toMatch(/<button class="scrim svelte-[\w-]+ dragging"[^>]*style="opacity: 0.4;"/)
    expect(body).toMatch(/<div class="panel svelte-[\w-]+ dragging"[^>]*style="transform: translateX\(-180px\);"/)
  })

  it('eases to where the gesture ends, never past its open place', () => {
    const body = drawer(false, { x: 400, eased: true })
    expect(body).not.toContain('dragging')
    expect(body).toContain('style="transform: translateX(0px);"')
    expect(body).toContain('style="opacity: 1;"')
  })

  it('ignores the pull once open', () => {
    expect(drawer(true, { x: 120, eased: false })).not.toMatch(/dragging|style=/)
  })

  it('holds the focus, Tab and Escape only while open, and closes on a tap outside it', () => {
    const source = flat(drawerSource)
    expect(source).toContain('const node = panel if (open && node !== null) { return hold(node, () => onclose()) }')
    expect(source).toContain('aria-hidden="true" style:opacity={dragged ? Math.min(1, pull.x / width) : undefined} onclick={onclose}')
    expect(source).toContain('bind:clientWidth={width} bind:this={panel}')
  })

  it.each([
    '.layer { position: fixed; inset: 0; z-index: 7; visibility: hidden; transition: visibility 0s linear var(--sheet-out); }',
    '.layer.shown { visibility: visible; transition: none; }',
    'background: var(--veil); opacity: 0; touch-action: none;',
    '.panel { display: flex; flex-direction: column; position: absolute;',
    'width: calc(min(320px, 82vw) + env(safe-area-inset-left));',
    'overflow-y: auto; overscroll-behavior: contain; border-right: 1px solid var(--border);',
    'background: linear-gradient(var(--panel), var(--panel)), var(--glass);',
    'transform: translateX(-100%); transition: transform var(--sheet-out) cubic-bezier(0.33, 1, 0.68, 1);',
    '.panel.open { transform: none; transition: transform var(--sheet-in) cubic-bezier(0.22, 1, 0.36, 1); }',
    '.scrim.dragging, .panel.dragging { transition: none; }',
    '@media (prefers-reduced-motion: reduce) { .layer, .scrim, .panel, .open .scrim, .panel.open { transition: none; } }',
  ])('holds %s', (text) => {
    expect(flat(drawerSource)).toContain(text)
  })
})
