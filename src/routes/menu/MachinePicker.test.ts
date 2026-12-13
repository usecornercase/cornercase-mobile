import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import type { ConnectionView_Serialize, MachineView_Serialize, ProbeView } from '../../lib/bindings'
import { Probes } from '../../lib/probes.svelte'
import rowSource from '../../lib/ui/MachineRow.svelte?raw'
import MachinePicker from './MachinePicker.svelte'
import pickerSource from './MachinePicker.svelte?raw'

const machine = (id: number, name: string): MachineView_Serialize => ({
  id,
  name,
  routes: [{ kind: 'cli', url: `ws://${name.toLowerCase()}.lan:9000/`, has_token: true }],
  last_route: null,
  demo: false,
})

const MACHINES = [machine(1, 'Studio'), machine(2, 'Desk'), machine(3, 'Laptop'), machine(4, 'Attic')]

const DEMO = { ...machine(4294967295, 'Demo machine'), routes: [], demo: true }

const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://192.168.1.20:7000/' }

const PROBED: Record<number, ProbeView> = {
  2: { state: 'answers', route: 'ws://desk.lan:9000/' },
  3: {
    state: 'no_answer',
    failures: [
      { route: 'ws://laptop.lan:9000/', error: { code: 'timeout', message: 'timed out' } },
      { route: 'ws://100.64.0.3:9000/', error: { code: 'connect', message: 'connection refused' } },
    ],
  },
}

const probed = async () => {
  const probes = new Probes({
    machineProbe: (id) => (id in PROBED ? Promise.resolve({ status: 'ok', data: PROBED[id] }) : new Promise(() => {})),
  })
  void probes.check([4])
  await probes.check([2, 3])
  return probes
}

const picker = async (
  connection: ConnectionView_Serialize = CONNECTED,
  probes: Promise<Probes> = probed(),
  machines = MACHINES,
) =>
  render(MachinePicker, {
    props: {
      machines,
      active: machines[0].id,
      connection,
      probes: await probes,
      oncancel: () => {},
      onopened: () => {},
      onpick: () => {},
      onedit: () => {},
      onrescan: () => {},
      onadd: () => {},
      ondemo: () => {},
    },
  }).body

const rows = (body: string) => body.split(/(?=<li class="machine )/).slice(1)

const flat = (text: string) => text.replace(/\s+/g, ' ')

const scanAgain = /<button class="button plain svelte-[\w-]+ compact" type="button">(?:<!--[^>]*-->| )*Scan again/

const withRescannable = async () => {
  const views: Record<number, ProbeView> = { 2: { state: 'not_paired' }, 3: { state: 'no_token' }, 4: PROBED[2] }
  const probes = new Probes({ machineProbe: (id) => Promise.resolve({ status: 'ok', data: views[id] }) })
  await probes.check([2, 3, 4])
  return rows(await picker(CONNECTED, Promise.resolve(probes)))
}

describe('MachinePicker', () => {
  it('is a sheet named Machines, with its title', async () => {
    const body = await picker()
    expect(body).toMatch(/role="dialog" aria-modal="true" aria-label="Machines"/)
    expect(body).toMatch(/<h2 class="heading svelte-[\w-]+">Machines<\/h2>/)
  })

  it('lists the machines in the order saved', async () => {
    const names = rows(await picker()).map((row) => row.match(/<span class="name svelte-[\w-]+">([^<]*)<\/span>/)?.[1])
    expect(names).toEqual(['Studio', 'Desk', 'Laptop', 'Attic'])
  })

  it('marks the active one current, filled and checked, not to be picked, with its connection', async () => {
    const [active, desk] = rows(await picker())
    expect(active).toMatch(/^<li class="machine svelte-[\w-]+ active">/)
    expect(active).toContain('<div class="pick svelte-')
    expect(active).toContain('aria-current="true"')
    expect(active).toMatch(/<span class="text done svelte-[\w-]+">Connected · via 192.168.1.20:7000<\/span>/)
    expect(active).toMatch(/<span class="dot done svelte-[\w-]+"><\/span>/)
    expect(active).toMatch(/<span class="check svelte-[\w-]+"><svg[^>]*width="20"[^]*?<path d="M20 6 9 17l-5-5">/)
    expect(desk).not.toMatch(/active|class="check/)
  })

  it('shows each other one as a button with what its probe said, quiet when it does not answer', async () => {
    const [, desk, laptop] = rows(await picker())
    for (const row of [desk, laptop]) {
      expect(row).toMatch(/<button class="pick svelte-[\w-]+" type="button">/)
    }
    expect(desk).toMatch(/<span class="dot done svelte-[\w-]+"><\/span>[^]*?<span class="text done svelte-[\w-]+">Answers via desk.lan:9000<\/span>/)
    expect(laptop).toMatch(/<span class="dot quiet svelte-[\w-]+"><\/span>[^]*?<span class="text quiet svelte-[\w-]+">No answer<\/span>/)
  })

  it('folds the error of each route of one that did not answer', async () => {
    const [, desk, laptop] = rows(await picker())
    expect(desk).not.toContain('<details')
    expect(laptop).toMatch(/<details class="failures svelte-[\w-]+"><summary class="summary svelte-[\w-]+">Errors by route<\/summary>/)
    const routes = [...laptop.matchAll(/<span class="address svelte-[\w-]+">([^<]*)<\/span> <span class="message svelte-[\w-]+">([^<]*)<\/span>/g)]
    expect(routes.map(([, address, message]) => [address, message])).toEqual([
      ['laptop.lan:9000', 'timed out'],
      ['100.64.0.3:9000', 'connection refused'],
    ])
  })

  it('spins while a probe runs', async () => {
    const attic = rows(await picker())[3]
    expect(attic).toMatch(/<span class="spinner svelte-[\w-]+" aria-hidden="true">[^]*?<span class="text working svelte-[\w-]+">Checking…<\/span>/)
    expect(attic).not.toContain('class="dot')
  })

  it('ends every row with ⓘ, named by its machine', async () => {
    const names = rows(await picker()).map((row) => row.match(/<button class="tool svelte-[\w-]+" type="button" aria-label="([^"]*)"><svg[^>]*width="22"/)?.[1])
    expect(names).toEqual(['About Studio', 'About Desk', 'About Laptop', 'About Attic'])
  })

  it('has no Check again any more, since opening it probes', async () => {
    expect(await picker()).not.toContain('Check again')
    expect(rowSource).not.toContain('oncheck')
  })

  it('offers Scan again on no other row while the active one is not paired, and on no row that answers', async () => {
    const [, ...others] = rows(await picker({ state: 'not_paired' }))
    expect(others.filter((row) => scanAgain.test(row))).toEqual([])
    expect(rows(await picker()).filter((row) => scanAgain.test(row))).toEqual([])
  })

  it('offers Scan again on the others whose probe says they are not paired or have no secret', async () => {
    expect((await withRescannable()).map((row) => scanAgain.test(row))).toEqual([false, true, true, false])
  })

  it('offers Scan again on the active one the machine forgot, with the text of the bar', async () => {
    const [active] = rows(await picker({ state: 'not_paired' }))
    expect(active).toMatch(scanAgain)
    expect(active).toContain('This machine no longer recognizes this phone')
    expect(active).toContain('Scan its code again in Machines')
  })

  it('tags the demo Demo beside its name, connected with no address', async () => {
    const [shown, studio] = rows(await picker({ state: 'connected', route: '' }, probed(), [DEMO, ...MACHINES]))
    expect(shown).toMatch(
      /<span class="title svelte-[\w-]+"><span class="name svelte-[\w-]+">Demo machine<\/span> <!--\[0?--><span class="tag svelte-[\w-]+">Demo<\/span>/,
    )
    expect(shown).toMatch(/<span class="text done svelte-[\w-]+">Connected<\/span>/)
    expect(studio).not.toContain('class="tag')
  })

  it('ends with Add machine and Try the demo, under a rule', async () => {
    expect(await picker()).toMatch(
      /<div class="actions svelte-[\w-]+"><button class="action add svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<\/svg><!----> Add machine<\/button> <!--\[0?--><button class="action demo svelte-[\w-]+" type="button"><svg[^>]*width="24"[^]*?<path d="M6 3 20 12 6 21 6 3"><\/path>[^]*?<\/svg><!----> Try the demo<\/button>/,
    )
  })

  it('ends with a Close that only readers and switches see, so the sheet can be left without acting', async () => {
    expect(await picker()).toMatch(
      /Try the demo<\/button><!--\]--><\/div> <button class="spoken close svelte-[\w-]+" type="button">Close<\/button>/,
    )
    expect(flat(pickerSource)).toContain('<button class="spoken close" type="button" onclick={oncancel}>Close</button>')
  })

  it('shows Close while a keyboard has the focus on it, so Tab never lands on nothing', () => {
    expect(flat(pickerSource)).toContain(
      '.close:focus-visible { position: static; width: auto; height: auto; min-height: 44px; overflow: visible; clip-path: none;',
    )
  })

  it('offers no demo while the demo is listed', async () => {
    const body = await picker({ state: 'connected', route: '' }, probed(), [DEMO, ...MACHINES])
    expect(body).toContain('Add machine')
    expect(body).not.toContain('Try the demo')
  })

  it.each([
    '.list { max-height: 50vh; margin: 0 calc(-1 * var(--inset-wide));',
    '.actions { display: flex; flex-direction: column; border-top: 1px solid var(--border); }',
    'gap: var(--inset-wide); min-height: 52px;',
    '.add { color: var(--accent); }',
    '.demo { color: var(--soft); }',
  ])('holds %s', (text) => {
    expect(flat(pickerSource)).toContain(text)
  })

  it.each([
    '.active { background: var(--panel); }',
    'min-height: 64px;',
    '.name { overflow: hidden; font-size: 17px; font-weight: 600;',
    '.done { color: var(--done); }',
    '.failed { color: var(--failed); }',
    '.quiet { color: var(--muted); }',
    '.working { color: var(--soft); }',
    '.check { display: flex; flex: none; color: var(--accent); }',
    '.mark { display: flex; flex: none; align-items: center; justify-content: center; width: 12px; }',
    '.failures { padding: 0 0 var(--gap) calc(12px + var(--inset)); }',
  ])('draws a row with %s', (text) => {
    expect(flat(rowSource)).toContain(text)
  })
})

describe('MachinePicker wiring', () => {
  const script = flat(pickerSource)

  it('reloads the machines and probes the others on opening, and the one that stops being active', () => {
    expect(script).toContain('onMount(() => { onopened() void probes.open( machines.map(({ id }) => id), active, ) })')
    expect(script).toContain('$effect(() => { const now = active untrack(() => void probes.follow(now)) })')
  })

  it('counts down a retry of the active one like the bar', () => {
    expect(script).toContain('const clock = retryClock(() => connection)')
    expect(script).toContain('rowStatus(connectionOf(machine), probes.of(machine.id), clock.elapsed)')
  })

  it('cancels from the sheet, placed under what opened it in a wide window', () => {
    expect(script).toContain('<Sheet label="Machines" {anchor} {oncancel}>')
  })

  it('connects to the one picked, opens the one asked about, and scans again the one rejected', () => {
    expect(script).toContain('onpick={() => onpick(machine.id)}')
    expect(script).toContain('onedit={() => onedit(machine.id)}')
    expect(script).toContain('onrescan={() => onrescan(machine.id)}')
    expect(script).toContain('rejected={rescannable(connectionOf(machine), probes.of(machine.id))}')
    expect(flat(rowSource)).toContain('{#if rejected} <Button tone="plain" compact onclick={onrescan}>Scan again</Button> {/if}')
    expect(flat(rowSource)).toContain('<ToolButton icon="info" size={22} label={`About ${name}`} onclick={onedit} />')
  })

  it('adds a machine and asks for the demo, hidden while the demo is listed', () => {
    expect(script).toContain('const inDemo = $derived(machines.some((machine) => machine.demo))')
    expect(script).toContain('onclick={onadd}')
    expect(script).toContain('{#if !inDemo} <button class="action demo" type="button" onclick={ondemo}')
  })
})
