<script lang="ts">
  import { onMount } from 'svelte'
  import { commands } from '../lib/bindings'
  import { ThisDevice } from '../lib/thisDevice.svelte'
  import Glass from '../lib/ui/Glass.svelte'
  import NavBar from '../lib/ui/NavBar.svelte'
  import MachineForm from './MachineForm.svelte'

  let {
    taken,
    backTo,
    onback,
    onadded,
    onrouted,
    device = new ThisDevice(commands),
  }: {
    taken: string[]
    backTo: string | null
    onback: () => void
    onadded: (machine: number) => void
    onrouted: () => void
    device?: ThisDevice
  } = $props()

  onMount(() => {
    void device.load()
  })
</script>

<section class="screen">
  <NavBar {backTo} title="Add machine" {onback} topmost measure="form" />
  <Glass>
    <h2 class="heading adding">Add machine</h2>
    <MachineForm {taken} {onadded} onrouted={() => onrouted()} oncancel={onback} />
  </Glass>
  <section class="device">
    <h2 class="heading">This device</h2>
    {#if device.shown?.kind === 'done'}
      <p class="label">Identity fingerprint</p>
      <code class="fingerprint">{device.shown.data}</code>
    {:else if device.shown !== null}
      <p class="reason">{device.shown.error}</p>
    {/if}
  </section>
</section>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    padding: var(--gap) var(--gutter-form) 40px;
  }

  .heading {
    margin: 0;
    color: var(--soft);
    font-size: 13px;
    font-weight: 600;
  }

  .adding {
    padding: var(--inset-card) var(--inset-card) var(--gap);
  }

  .device {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 var(--inset);
  }

  .label,
  .reason {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .fingerprint {
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 16px;
    letter-spacing: 0.05em;
  }
</style>
