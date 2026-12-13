import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { ThisDevice, type DeviceCalls } from '../lib/thisDevice.svelte'
import AddMachine from './AddMachine.svelte'
import addMachineSource from './AddMachine.svelte?raw'

const loaded = async (identityFingerprint: DeviceCalls['identityFingerprint']) => {
  const device = new ThisDevice({ identityFingerprint })
  await device.load()
  return device
}

const FINGERPRINT = () => Promise.resolve({ status: 'ok' as const, data: '0a1b2c3d4e' })

const screen = async (device = loaded(FINGERPRINT)) =>
  render(AddMachine, {
    props: {
      taken: ['Studio'],
      backTo: 'Agents',
      onback: () => {},
      onadded: () => {},
      onrouted: () => {},
      device: await device,
    },
  }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('AddMachine', () => {
  it('goes back to the agents from a bar with its title', async () => {
    const body = await screen()
    expect(body).toMatch(/<div class="bar ios svelte-[\w-]+ fixed topmost form"[^]*?aria-label="Back to Agents"/)
    expect(body).toMatch(/<div class="center svelte-[\w-]+">(<!--[^>]*-->)*<h1 class="title svelte-[\w-]+">Add machine<\/h1>/)
  })

  it('opens the form at once, in a card under its heading', async () => {
    expect(await screen()).toMatch(/<h2 class="heading svelte-[\w-]+">Add machine<\/h2>(<!--[^>]*-->)* <form class="form/)
  })

  it('goes back on the form’s Cancel, and passes the names taken', () => {
    expect(flat(addMachineSource)).toContain('<MachineForm {taken} heading="Add machine" {onadded} onrouted={() => onrouted()} oncancel={onback} />')
  })

  it('shows the fingerprint of this device in monospace', async () => {
    expect(await screen()).toMatch(
      /<h2 class="heading svelte-[\w-]+">This device<\/h2> <!--\[0--><p class="label svelte-[\w-]+">Identity fingerprint<\/p> <code class="fingerprint svelte-[\w-]+">0a1b2c3d4e<\/code>/,
    )
    expect(flat(addMachineSource)).toContain('font-family: var(--font-mono);')
  })

  it('says why there is no fingerprint when the device has no identity', async () => {
    const body = await screen(
      loaded(() => Promise.resolve({ status: 'error', error: { code: 'no_identity', message: 'no identity yet' } })),
    )
    expect(body).toMatch(/<p class="reason svelte-[\w-]+">no identity yet<\/p>/)
    expect(body).not.toContain('<code')
  })

  it('loads the fingerprint on opening', () => {
    expect(flat(addMachineSource)).toContain('onMount(() => { void device.load() })')
  })
})
