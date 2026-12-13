import { Format } from '@tauri-apps/plugin-barcode-scanner'
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import { AddMachine } from '../lib/addMachine.svelte'
import { Scanner, type ScannerApi } from '../lib/scanner.svelte'
import type { Offer } from '../lib/machineForm'
import SameOffer from '../lib/ui/SameOffer.svelte'
import ScanOverlay from '../lib/ui/ScanOverlay.svelte'
import overlaySource from '../lib/ui/ScanOverlay.svelte?raw'
import overPageSource from '../lib/ui/overPage.ts?raw'
import urlFieldSource from '../lib/ui/UrlField.svelte?raw'
import MachineForm from './MachineForm.svelte'
import NoMachines from './NoMachines.svelte'
import formSource from './MachineForm.svelte?raw'
import noMachinesSource from './NoMachines.svelte?raw'
import unreachableSource from '../lib/ui/Unreachable.svelte?raw'
import contractSource from '../../crates/core/src/cli/contract.rs?raw'

type Permission = Awaited<ReturnType<ScannerApi['checkPermissions']>>

const SCANNED = 'wss://studio.lan:9000/?code=4f9a&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO'

const camera = (permission: Permission, scan: ScannerApi['scan']) =>
  new Scanner(
    {
      checkPermissions: () => Promise.resolve(permission),
      requestPermissions: () => Promise.resolve(permission),
      scan,
      cancel: () => Promise.resolve(),
      openAppSettings: () => Promise.resolve(),
    },
    { add: () => {}, remove: () => {} },
  )

const qrCode = () => Promise.resolve({ content: SCANNED, format: Format.QRCode, bounds: null })

const overlay = async (scanner: Scanner) => {
  void scanner.scan()
  await new Promise((resolve) => setTimeout(resolve))
  return render(ScanOverlay, { props: { scanner } }).body
}

const flat = (text: string) => text.replace(/\s+/g, ' ')

const button = (body: string, label: string) =>
  body.match(new RegExp(`<button class="([^"]*)" type="(\\w+)"[^>]*>(?:<!--[^>]*-->| )*${label}<!---->`))

const words = (markup: string) =>
  markup
    .replace(/<svg[^]*?<\/svg>/g, '')
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const newest = () => {
  const since = /const SINCE[^=]*=([^;]*);/.exec(contractSource)?.[1] ?? ''
  const versions = [...since.matchAll(/"(\d+)\.(\d+)\.(\d+)"/g)].map((match) => match.slice(1).map(Number))
  const [highest] = versions.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])
  return highest.join('.')
}

describe('NoMachines', () => {
  const body = render(NoMachines, { props: { onadded: () => {}, ondemo: () => {} } }).body

  it('says what the app is under the brand, then how to pair a computer, step by step', () => {
    expect(words(body)).toBe(
      [
        'cornercase Follow, answer and start your agents from your phone.',
        'Pair your computer',
        '1 Open cornercase on your computer Linux or macOS, version 0.14.13 or later',
        '2 Settings › Remote › Phone app Turn it on and it shows a code',
        '3 Scan that code With the phone on the same Wi-Fi, or on Tailscale',
        'Scan the code Paste the code instead',
        'No machine nearby? Try a demo',
        'New to cornercase? usecornercase.dev',
      ].join(' '),
    )
  })

  it('asks for the version of cornercase the app needs, the newest it relies on', () => {
    expect(body).toContain(`version ${newest()} or later`)
  })

  it('scans first, with the primary ready to be pressed, and offers pasting, the demo and the site as links', () => {
    expect(body).toMatch(
      /<button class="button primary svelte-[\w-]+" type="button">(?:<!--[^>]*-->| )*<svg[^]*?<\/svg><!----> Scan the code<!---->/,
    )
    expect(button(body, 'Paste the code instead')?.[1]).toMatch(/^button link svelte-[\w-]+$/)
    expect(button(body, 'Try a demo')?.[1]).toMatch(/^button link svelte-[\w-]+$/)
    expect(button(body, 'usecornercase.dev')?.[1]).toMatch(/^button link svelte-[\w-]+$/)
    expect(body.match(/<button/g)).toHaveLength(4)
    expect(body).not.toMatch(/disabled|aria-(disabled|busy)/)
  })

  it('shows no form yet', () => {
    expect(body).not.toContain('<form')
    expect(body).not.toContain('Machine code')
  })

  const markup = flat(noMachinesSource)

  it('opens the form with the code scanned, or empty to paste one, and goes back to the steps on Cancel', () => {
    expect(markup).toContain('<Button onclick={() => void scanner.scanTo((url) => (open = { scanned: url }))}>')
    expect(markup).toContain('<Button tone="link" onclick={() => (open = {})}>Paste the code instead</Button>')
    expect(markup).toContain(
      '<MachineForm heading="Add machine" scanned={open.scanned} {scanner} {onadded} onrouted={onadded} oncancel={() => (open = null)} />',
    )
  })

  it('shows why the camera did not open under Scan the code', () => {
    expect(markup).toContain('Scan the code </Button> <ScanOverlay {scanner} />')
  })

  it('hides the tagline, the demo and the foot with the form, and keeps the wordmark for the screen readers', () => {
    expect(markup).toContain('{:else} <Mark unit={3} /> <h1 class="spoken"><Wordmark size={22} /></h1> {/if} </header>')
    expect(markup).toContain(
      '</Glass> {#if open === null} <DemoOffer {ondemo} /> {/if} </div> {#if open === null} <p class="foot">',
    )
  })

  it('opens the site in the browser', () => {
    expect(markup).toContain("const SITE = 'https://usecornercase.dev'")
    expect(markup).toContain('<Button tone="link" onclick={() => void follow(opener, SITE)}>usecornercase.dev</Button>')
  })

  it.each([
    '.tagline { max-width: 330px; margin: 0; color: var(--soft); font-size: 16px; text-align: center; text-wrap: pretty; }',
    '.heading { margin: 0; color: var(--text); font-size: 17px; font-weight: 600; }',
    'min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));',
    'margin: auto 0 0; color: var(--muted); font-size: 14px;',
  ])('holds %s', (text) => {
    expect(markup).toContain(text)
  })

  it('sends to Phone app in cornercase for the code, never to the bridge', () => {
    expect(body).toContain('Settings › Remote › Phone app')
    const sources = [noMachinesSource, formSource, urlFieldSource, overlaySource, unreachableSource]
    expect(sources.filter((source) => /bridge/i.test(source))).toEqual([])
  })
})

describe('MachineForm', () => {
  const body = render(MachineForm, { props: { onadded: () => {}, onrouted: () => {}, oncancel: () => {} } }).body

  it('is a form', () => {
    expect(body).toMatch(/^(<!--[^>]*-->| )*<form class="form svelte-[\w-]+" tabindex="-1">/)
  })

  it('puts its heading above it when given one', () => {
    const props = { heading: 'Add machine', onadded: () => {}, onrouted: () => {}, oncancel: () => {} }
    const headed = render(MachineForm, { props }).body
    expect(headed).toMatch(/^(<!--[^>]*-->)*<h2 class="heading svelte-[\w-]+">Add machine<\/h2>(<!--[^>]*-->)* <form/)
  })

  it('asks for the machine code in a field that leaves it as pasted', () => {
    expect(body).toMatch(
      /<label class="label svelte-[\w-]+" for="(\w+)-input">Machine code<\/label>(?:<!--[^>]*-->)* <input id="\1-input" class="input svelte-[\w-]+" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="url" value=""\/>/,
    )
  })

  it('offers scanning the QR code above the code field', () => {
    expect(body).toMatch(
      /<button class="button plain svelte-[\w-]+" type="button"[^>]*>(?:<!--[^>]*-->| )*<svg[^]*?<\/svg><!----> Scan QR code<!---->/,
    )
    expect(body.indexOf('Scan QR code')).toBeLessThan(body.indexOf('Machine code'))
  })

  it('asks for a name, with a placeholder until there is a code', () => {
    expect(body).toMatch(
      /<label class="label svelte-[\w-]+" for="(\w+)-input">Name<\/label>(?:<!--[^>]*-->)* <input id="\1-input" class="input svelte-[\w-]+" type="text" autocomplete="off" placeholder="Name" value=""\/>/,
    )
  })

  it('ends with Cancel, plain, and Add, the primary that submits', () => {
    expect(button(body, 'Cancel')?.slice(1)).toEqual([expect.stringMatching(/^button plain svelte-[\w-]+$/), 'button'])
    expect(button(body, 'Add')?.slice(1)).toEqual([expect.stringMatching(/^button primary svelte-[\w-]+$/), 'submit'])
  })

  it('shows no problem before it is sent', () => {
    expect(body).not.toMatch(/role="alert"|aria-invalid|disabled/)
  })

  const script = flat(formSource)

  it('submits through AddMachine, with the commands, the handover and the toasts', () => {
    expect(script).toContain(
      'const form = new AddMachine( commands, (machine) => onadded(machine), (machine) => onrouted(machine), (toast) => void events.toast.emit(toast), )',
    )
    expect(script).toContain('event.preventDefault() void form.submit(taken)')
  })

  it('forgets the secret a code was traded for as it goes away', () => {
    expect(script).toContain('return () => { void scanner.stop() void form.close() }')
  })

  it('takes no names as taken unless told', () => {
    expect(script).toContain('let { taken = [],')
  })

  it('holds still while adding: fields and Cancel off, the spinner and Adding… on Add', () => {
    expect(script).toContain(
      '<UrlField bind:value={form.url} error={form.urlError} disabled={form.held} {scanner} onscanned={fill} />',
    )
    expect(script).toContain('const fill = (url: string) => void form.fill(url, taken)')
    expect(script).toContain(
      '<Field label="Name" bind:value={form.name} error={form.nameError} placeholder={placeholderName(form.url, taken)} disabled={form.held} noteId={form.answered === null ? null : `${id}-note`} />',
    )
    expect(script).toContain('<Button tone="plain" resting={form.busy} onclick={oncancel}>Cancel</Button>')
    expect(script).toContain('<Button type="submit" busy={form.busy}>{label}</Button>')
    expect(script).toContain("const label = $derived(form.checking ? 'Checking…' : form.busy ? 'Adding…' : 'Add')")
  })

  it('announces a problem of the form below its fields', () => {
    expect(script).toContain('{#if form.formError !== null} <p class="problem" role="alert">{form.formError}</p> {/if}')
  })

  it('checks a code scanned before it opened at once', () => {
    expect(script).toContain('onMount(() => { if (scanned !== undefined) { fill(scanned) }')
  })

  it('shows the answer and the code as a read-only line in the place of the code field once a scan answered', () => {
    expect(script).toContain(
      '{#if form.answered !== null} <Answered name={form.answered.name} line={reachText(form.answered.reach)} /> <Field label="Machine code" value={codeLine(form.url)} readonly /> {:else} <UrlField',
    )
  })

  it('notes under the name where it came from once a scan answered', () => {
    expect(script).toContain('{#if form.answered !== null} <p class="note" id="{id}-note">{note}</p> {/if}')
    expect(script).toContain(
      "const note = $derived(givenName(form.url, taken) ? 'The name cornercase gave it. Change it if you like.' : 'Change it if you like.')",
    )
  })

  it('gives the focus back to the form when it comes back from the panel, and never on opening', () => {
    expect(script).toContain('$effect(() => { if (form.unreachable) { panelled = true } })')
    expect(script).toContain('const focusBack = (node: HTMLElement) => { if (panelled) { node.focus() } }')
    expect(script).toContain('<form class="form" tabindex="-1" onsubmit={submit} {@attach focusBack}>')
    expect(script).toContain('.form:focus { outline: none; }')
  })

  it('gives its place, heading included, to the panel when the machine did not answer, with the notices of the camera', () => {
    expect(script).toContain(
      '{#if form.unreachable} <Unreachable name={form.called} busy={form.busy} onretry={() => void form.retry(taken)} onrescan={() => void scanner.scanTo(fill)} onpaste={() => form.restart()} > <ScanOverlay {scanner} /> </Unreachable> {:else} {#if heading !== undefined} <h2 class="heading">{heading}</h2> {/if} <form',
    )
  })

  it.each([
    'padding: 0 var(--inset-card) var(--inset-card);',
    '.heading { margin: 0; padding: var(--inset-card) var(--inset-card) var(--gap); color: var(--text); font-size: 17px; font-weight: 600; }',
    '.note { margin: -2px 0 0; color: var(--muted); font-size: 13px; }',
    '.problem { margin: 0; color: var(--failed); font-size: 13px; }',
    'justify-content: flex-end; gap: var(--gap);',
  ])('holds %s', (text) => {
    expect(script).toContain(text)
  })
})

describe('the same machine offer', () => {
  const offer = (why: Offer['why'], checked = true): Offer => ({
    url: SCANNED,
    name: 'studio.lan',
    machine: 3,
    saved: 'Studio',
    why,
    checked,
  })

  const shown = (made: Offer, busy = false) =>
    render(SameOffer, { props: { offer: made, busy, onroute: () => {}, onnew: () => {}, onback: () => {} } }).body

  it('says why, then offers the route first as the primary, a new machine and Back', () => {
    const body = shown(offer('boot'))
    expect(body).toMatch(/<div class="offer svelte-[\w-]+" role="group" aria-label="Same machine">/)
    expect(body).toContain('This code comes from the same machine as Studio.')
    expect(button(body, 'Add its addresses to Studio')?.[1]).toMatch(/^button primary svelte-[\w-]+$/)
    expect(button(body, 'Add as a new machine')?.[1]).toMatch(/^button plain svelte-[\w-]+$/)
    expect(button(body, 'Back')?.[1]).toMatch(/^button plain svelte-[\w-]+$/)
    expect(body.indexOf('Add its addresses')).toBeLessThan(body.indexOf('Add as a new machine'))
    expect(body).not.toContain('did not answer')
  })

  it('offers updating the token for the same address', () => {
    expect(shown(offer('address'))).toContain('Update the token of Studio')
  })

  it('warns when the machine could not be asked', () => {
    expect(shown(offer('name', false))).toMatch(
      /<p class="note svelte-[\w-]+">cornercase did not answer, so it could not be asked which machine it is.<\/p>/,
    )
  })

  it('holds every choice while one runs', () => {
    expect(shown(offer('boot'), true).match(/<button[^>]* disabled=""/g)).toHaveLength(3)
  })

  it('takes the place of Cancel and Add, with the choices through AddMachine', () => {
    const script = flat(formSource)
    expect(script).toContain('{#if form.offer === null} <div class="buttons">')
    expect(script).toContain(
      '{:else} <SameOffer offer={form.offer} busy={form.busy} onroute={() => void form.addRoute()} onnew={() => void form.addNew()} onback={() => form.back()} /> {/if}',
    )
  })
})

describe('scanning a QR code', () => {
  it('fills the URL with the code read and stops at the answer, adding nothing yet', async () => {
    const add = vi.fn(() => Promise.resolve({ status: 'ok' as const, data: 5 }))
    const onadded = vi.fn()
    const reach = { lan: false, tailscale: false }
    const form = new AddMachine(
      {
        machineAdd: add,
        machineMatch: () => Promise.resolve({ status: 'ok', data: { found: { kind: 'none' }, checked: true, reach } }),
        machineMerge: () => Promise.resolve({ status: 'ok', data: { added: [], token_updated: false, skipped: [] } }),
        machineFormClosed: () => Promise.resolve(),
      },
      onadded,
      () => {},
      () => {},
    )
    const url = await camera('granted', qrCode).scan()
    await form.fill(url ?? '')
    expect([form.url, form.answered, add.mock.calls, onadded.mock.calls]).toEqual([
      SCANNED,
      { name: 'studio.lan', reach },
      [],
      [],
    ])
  })

  it('hands the code read to the form, and nothing when there is none', () => {
    const script = flat(urlFieldSource)
    expect(script).toContain('scanner = new Scanner(barcode, pageClasses), }')
    expect(script).toContain('$effect(() => () => void scanner.stop())')
    expect(script).toContain('<Button tone="plain" resting={disabled} onclick={() => void scanner.scanTo(onscanned)}>')
  })

  it('shows nothing over the form until a scan starts', () => {
    const body = render(ScanOverlay, { props: { scanner: camera('granted', qrCode) } }).body
    expect(body).not.toMatch(/layer|notice|button/)
  })

  it('puts a frame and Cancel over the camera while it scans', async () => {
    const body = await overlay(camera('granted', () => new Promise(() => {})))
    expect(body).toMatch(/<div class="layer svelte-[\w-]+"><div class="frame svelte-[\w-]+"><\/div>/)
    expect(body).toContain('Point the camera at the QR code in cornercase › Settings › Remote › Phone app.')
    expect(button(body, 'Cancel')?.slice(1)).toEqual([expect.stringMatching(/^button plain svelte-[\w-]+$/), 'button'])
  })

  it('offers Open Settings when the camera is not allowed, with the field still there to paste', async () => {
    const body = await overlay(camera('denied', qrCode))
    expect(body).toContain('Camera access is off. Turn it on in Settings, or paste the code below.')
    expect(button(body, 'Open Settings')?.slice(1)).toEqual([
      expect.stringMatching(/^button plain svelte-[\w-]+$/),
      'button',
    ])
    expect(body).not.toContain('layer')
  })

  it('says why the scan failed and leaves pasting to the field', async () => {
    const body = await overlay(camera('granted', () => Promise.reject(new Error('No camera available'))))
    expect(body).toContain('Could not scan the code. Paste the code below.')
    expect(body).toMatch(/<p class="detail svelte-[\w-]+">No camera available<\/p>/)
  })

  const markup = flat(overlaySource)

  it('cancels with the scanner and opens the settings through it', () => {
    expect(markup).toContain('<Button tone="plain" onclick={() => void scanner.stop()}>Cancel</Button>')
    expect(markup).toContain(
      '<Button tone="plain" onclick={() => void scanner.openSettings()}>Open Settings</Button>',
    )
  })

  it('lays the frame over the whole page, out of the hidden app', () => {
    expect(markup).toContain('<div class="layer" {@attach overPage}>')
    expect(markup).toContain("import { overPage } from './overPage'")
    expect(flat(overPageSource)).toContain('document.body.append(node) return () => node.remove()')
    expect(markup).toContain('.layer { position: fixed; inset: 0; z-index: 20;')
    expect(markup).toContain('box-shadow: 0 0 0 100vmax var(--veil);')
  })
})
