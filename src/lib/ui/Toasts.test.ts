import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { Shown } from '../toasts'
import Toasts from './Toasts.svelte'
import toastsSource from './Toasts.svelte?raw'

const INFO: Shown = { id: 1, level: 'info', message: 'Machine added', count: 1, at: 0 }
const ERROR: Shown = { id: 2, level: 'error', message: 'Could not reach the machine', count: 3, at: 0 }
const CLOSED: Shown = {
  id: 3,
  level: 'info',
  message: 'Closed Builder',
  count: 1,
  at: 0,
  action: { label: 'Reopen', run: () => {} },
}

const toasts = (items: Shown[], below?: number) =>
  render(Toasts, { props: { items, ondismiss: () => {}, onhold: () => {}, onrelease: () => {}, below } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('Toasts', () => {
  it('draws each toast as a glass card filled by one button with its bar and text', () => {
    const body = toasts([INFO, ERROR])
    expect(body).toMatch(
      /<div class="toast info svelte-[\w-]+" role="presentation"><div class="glass [^"]+"><span class="highlight [^"]+"><\/span> <div class="row svelte-[\w-]+"><button class="body svelte-[\w-]+" type="button"><span class="bar svelte-[\w-]+"><\/span> <span class="text svelte-[\w-]+">Machine added<\/span>/,
    )
    expect(body).toMatch(/<div class="toast error svelte-[\w-]+" role="presentation">.*?<button class="body [^"]+" type="button">.*?>Could not reach the machine<\/span>/)
  })

  it('puts no block inside a button', () => {
    expect(toasts([INFO, ERROR, CLOSED])).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*<div/)
  })

  it('draws the action of a toast as a second button beside its body', () => {
    expect(toasts([CLOSED])).toMatch(
      /<button class="body [^"]+" type="button">.*?>Closed Builder<\/span>.*?<\/button> <!--\[0--><button class="action svelte-[\w-]+" type="button">Reopen<\/button><!--\]--><\/div>/,
    )
  })

  it('draws only the body of a toast without an action', () => {
    const body = toasts([INFO, ERROR])
    expect(body.match(/<button/g)).toHaveLength(2)
    expect(body).not.toContain('class="action')
  })

  it('holds a toast with an action while the focus is inside it, and only such a toast', () => {
    expect(flat(toastsSource)).toContain(
      'onfocusin={toast.action ? () => onhold(toast.id) : undefined} onfocusout={toast.action ? () => onrelease(toast.id) : undefined}',
    )
  })

  it('dismisses the toast and then runs its action when the action is tapped', () => {
    expect(toastsSource).toContain('onclick={() => acted(toast.id, action)}')
    expect(flat(toastsSource)).toContain('ondismiss(id) action.run()')
  })

  it('shows the count only when a toast has merged', () => {
    const body = toasts([INFO, ERROR])
    expect(body).toMatch(/<span class="count svelte-[\w-]+">×3<\/span>/)
    expect(body.match(/class="count/g)).toHaveLength(1)
  })

  it('announces new toasts politely', () => {
    expect(toasts([])).toMatch(/<div class="toasts svelte-[\w-]+" aria-live="polite" style="--below: 0px;">/)
  })

  it('sits below the connection bar when it shows', () => {
    expect(toasts([INFO], 40)).toContain('style="--below: 40px;"')
  })

  it('dismisses the toast tapped and gives :active to touches', () => {
    expect(toastsSource).toContain('onclick={() => ondismiss(toast.id)}')
    expect(toastsSource).toContain('ontouchstart={() => {}}')
  })

  it('follows a finger that takes it up, by the primary one alone, and lets go when the system takes it', () => {
    const source = flat(toastsSource)
    expect(source).toContain('if (event.isPrimary && event.button === 0) { pull.press(id, event.pointerId, event.clientY) }')
    expect(source).toContain('event.currentTarget.setPointerCapture(event.pointerId)')
    expect(source).toContain('onpointerup={(event) => pull.lift(event.pointerId)}')
    expect(source).toContain('onpointercancel={(event) => pull.settle(event.pointerId)}')
    expect(source).toContain('onpointerleave={(event) => pull.settle(event.pointerId)}')
    expect(source).toContain('.toast.pulled { transition: none; }')
  })

  it('drops each toast in and fades it out', () => {
    expect(toastsSource).toContain('{#each items as toast (toast.id)}')
    expect(flat(toastsSource)).toContain('<div class="toast {toast.level}" class:pulled=')
    expect(flat(toastsSource)).toContain(': undefined} in:dropIn out:fadeOut > <Glass>')
  })

  it.each([
    'position: fixed; top: 0; left: var(--pane-left); right: 0;',
    'padding: calc(env(safe-area-inset-top) + var(--below) + var(--gap)) var(--inset-wide) 0; pointer-events: none;',
    'width: 100%; max-width: 520px; pointer-events: auto; touch-action: none;',
    'flex: 1; min-width: 0; min-height: 44px; padding: 10px 14px; border: 0; background: none;',
    '.row { display: flex; align-items: stretch; }',
    'min-width: 44px; min-height: 44px; padding: 0 16px; border: 0; background: none; color: var(--accent);',
    'font-size: 15px; font-weight: 600;',
    '.action:active { background: var(--hover); }',
    ':global(html.pointing) .action:hover:not(:active) { background: var(--hover); }',
    'font: inherit; text-align: left;',
    'width: 3px; height: 18px; border-radius: 999px;',
    '.info .bar { background: var(--accent); box-shadow: 0 0 8px rgb(116 163 255 / 0.6); }',
    '.error .bar { background: var(--failed); box-shadow: 0 0 8px rgb(255 107 139 / 0.6); }',
    'border-radius: var(--radius-chip); background: var(--selected); color: var(--muted);',
  ])('holds %s', (text) => {
    expect(flat(toastsSource)).toContain(text)
  })
})
