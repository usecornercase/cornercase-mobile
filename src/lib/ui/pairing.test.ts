import { createRawSnippet } from 'svelte'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import Answered from './Answered.svelte'
import MenuTip from './MenuTip.svelte'
import Steps from './Steps.svelte'
import Unreachable from './Unreachable.svelte'
import answeredSource from './Answered.svelte?raw'
import menuTipSource from './MenuTip.svelte?raw'
import stepsSource from './Steps.svelte?raw'
import unreachableSource from './Unreachable.svelte?raw'

const flat = (text: string) => text.replace(/\s+/g, ' ')

const words = (markup: string) =>
  markup
    .replace(/<svg[^]*?<\/svg>/g, '')
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const noop = () => {}

const buttons = (markup: string) =>
  [
    ...markup.matchAll(/<button class="button (\w+) svelte-[\w-]+( resting)?( busy)?"[^>]*>(?:<[^>]*>|\s)*([^<]+)</g),
  ].map((match) => [match[4].trim(), match[1], match[2] !== undefined || match[3] !== undefined])

describe('Steps', () => {
  const body = render(Steps, {
    props: {
      steps: [
        { title: 'Open it', detail: 'On the computer' },
        { title: 'Scan it', detail: 'With the phone' },
      ],
    },
  }).body

  it('lists the steps in order, each with its title and detail, numbered for the eye only', () => {
    expect(body).toMatch(/^(<!--[^>]*-->)*<ol class="steps svelte-[\w-]+">/)
    expect(words(body)).toBe('1 Open it On the computer 2 Scan it With the phone')
    expect([...body.matchAll(/<span class="number svelte-[\w-]+" aria-hidden="true">(\d)<\/span>/g)].length).toBe(2)
  })

  it.each([
    '.number { display: flex; flex: none; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: 14px; font-weight: 600; }',
    '.title { margin: 0; color: var(--text); font-size: 16px; font-weight: 600; }',
    '.detail { margin: 0; color: var(--muted); font-size: 14px; }',
  ])('holds %s', (rule) => {
    expect(flat(stepsSource)).toContain(rule)
  })
})

describe('Answered', () => {
  it('says the machine answered and how it is reached, as a status', () => {
    const body = render(Answered, {
      props: { name: 'Studio', line: 'On Wi-Fi' },
    }).body
    expect(body).toMatch(/<div class="answered svelte-[\w-]+" role="status">/)
    expect(body).toContain('M20 6 9 17l-5-5')
    expect(words(body)).toBe('Studio answered On Wi-Fi')
  })

  it('leaves the line out when the reach is unknown', () => {
    const body = render(Answered, {
      props: { name: 'Studio', line: null },
    }).body
    expect(words(body)).toBe('Studio answered')
    expect(body).not.toContain('class="line')
  })

  it.each([
    '.answered { display: flex; align-items: center;',
    'border: 1px solid color-mix(in srgb, var(--done) 35%, transparent);',
    'background: color-mix(in srgb, var(--done) 10%, transparent);',
    '.icon { display: flex; color: var(--done); }',
  ])('holds %s', (rule) => {
    expect(flat(answeredSource)).toContain(rule)
  })
})

describe('Unreachable', () => {
  const draw = (busy: boolean) =>
    render(Unreachable, {
      props: {
        name: 'Studio',
        busy,
        onretry: noop,
        onrescan: noop,
        onpaste: noop,
        children: createRawSnippet(() => ({ render: () => '<p>notice</p>' })),
      },
    }).body

  it('says the machine did not answer, as an alert, and lists the three things to check in order', () => {
    const body = draw(false)
    expect(body).toMatch(/^(<!--[^>]*-->)*<div class="unreachable svelte-[\w-]+" role="alert" tabindex="-1">/)
    expect(body).toMatch(/<div class="disc svelte-[\w-]+ waiting">/)
    expect(words(body)).toBe(
      [
        'Studio did not answer',
        'The code is fine, but the phone could not reach the computer at any of its addresses.',
        'Same Wi-Fi as the computer? Away from it, both need Tailscale on.',
        'Is cornercase open on it? With Phone app still on in Settings › Remote.',
        "A firewall in the way? The computer must accept connections on cornercase's port.",
        'Try again Scan another code notice Paste the code instead',
      ].join(' '),
    )
  })

  it('offers Try again first, then the two ways out as links, with the notices between them', () => {
    expect(buttons(draw(false))).toEqual([
      ['Try again', 'primary', false],
      ['Scan another code', 'link', false],
      ['Paste the code instead', 'link', false],
    ])
  })

  it('holds all three while it tries again, the spinner on Try again', () => {
    const body = draw(true)
    expect(buttons(body)).toEqual([
      ['Try again', 'primary', true],
      ['Scan another code', 'link', true],
      ['Paste the code instead', 'link', true],
    ])
    expect(body).toMatch(/<button class="button primary svelte-[\w-]+ busy"[^>]*aria-busy="true"/)
  })

  it('wires each button to its handler', () => {
    expect(flat(unreachableSource)).toContain(
      '<Button {busy} onclick={onretry}>Try again</Button> <Button tone="link" resting={busy} onclick={onrescan}>Scan another code</Button> {@render children?.()} <Button tone="link" resting={busy} onclick={onpaste}>Paste the code instead</Button>',
    )
  })

  it('takes the focus as it replaces the form, without a ring', () => {
    expect(flat(unreachableSource)).toContain('const focused = (node: HTMLElement) => node.focus()')
    expect(flat(unreachableSource)).toContain('{@attach focused}')
    expect(flat(unreachableSource)).toContain('.unreachable:focus { outline: none; }')
  })

  it('draws no rule under the last check', () => {
    expect(unreachableSource).not.toContain('border-bottom')
  })

  it.each([
    '<Emblem icon="wifi-off" tone="waiting" title="{name} did not answer" lines={[LINE]} snug />',
    '.check { display: flex; align-items: flex-start; gap: var(--inset); padding: 14px 0; border-top: 1px solid var(--border); }',
    '.icon { display: flex; flex: none; color: var(--accent); }',
  ])('holds %s', (text) => {
    expect(flat(unreachableSource)).toContain(text)
  })
})

describe('MenuTip', () => {
  const body = render(MenuTip, {
    props: { text: 'The menu has the recap.', below: 52, ondismiss: noop },
  }).body

  it('says its text once, as a status, under the bar it measures from', () => {
    expect(body).toMatch(/<div class="tip svelte-[\w-]+" role="status" style="--below: 52px;">/)
    expect(words(body)).toBe('The menu has the recap.')
  })

  it('closes on a named button', () => {
    expect(body).toMatch(/<button class="dismiss svelte-[\w-]+" type="button" aria-label="Dismiss">/)
    expect(flat(menuTipSource)).toContain('onclick={ondismiss}')
  })

  it.each([
    'top: calc(env(safe-area-inset-top) + var(--below) + 6px);',
    'left: calc(env(safe-area-inset-left) + var(--inset));',
    'z-index: 6;',
    'max-width: min(280px, calc(100vw - env(safe-area-inset-left) - 2 * var(--inset) - 88px));',
    ':global(html.split) .tip { max-width: min(280px, calc(var(--side) - env(safe-area-inset-left) - 2 * var(--inset) - 88px)); }',
    'background: var(--raised);',
    'box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);',
    'in:dropIn out:fadeOut',
  ])('holds %s', (text) => {
    expect(flat(menuTipSource)).toContain(text)
  })
})
