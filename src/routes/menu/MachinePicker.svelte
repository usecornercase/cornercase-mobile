<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { commands, type ConnectionView_Serialize, type MachineView_Serialize } from '../../lib/bindings'
  import { rescannable, rowStatus } from '../../lib/machineRows'
  import { Probes } from '../../lib/probes.svelte'
  import { retryClock } from '../../lib/retryClock.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import MachineRow from '../../lib/ui/MachineRow.svelte'
  import Sheet from '../../lib/ui/Sheet.svelte'

  let {
    machines,
    active,
    connection,
    anchor = null,
    probes = new Probes(commands),
    oncancel,
    onopened,
    onpick,
    onedit,
    onrescan,
    onadd,
    ondemo,
  }: {
    machines: MachineView_Serialize[]
    active: number | null
    connection: ConnectionView_Serialize
    anchor?: HTMLElement | null
    probes?: Probes
    oncancel: () => void
    onopened: () => void
    onpick: (machine: number) => void
    onedit: (machine: number) => void
    onrescan: (machine: number) => void
    onadd: () => void
    ondemo: () => void
  } = $props()

  const clock = retryClock(() => connection)

  const inDemo = $derived(machines.some((machine) => machine.demo))

  const connectionOf = (machine: MachineView_Serialize) => (machine.id === active ? connection : null)

  const shownFor = (machine: MachineView_Serialize) =>
    rowStatus(connectionOf(machine), probes.of(machine.id), clock.elapsed)

  onMount(() => {
    onopened()
    void probes.open(
      machines.map(({ id }) => id),
      active,
    )
  })

  $effect(() => {
    const now = active
    untrack(() => void probes.follow(now))
  })
</script>

<Sheet label="Machines" {anchor} {oncancel}>
  <h2 class="heading">Machines</h2>
  <ul class="list">
    {#each machines as machine (machine.id)}
      <MachineRow
        name={machine.name}
        demo={machine.demo}
        shown={shownFor(machine)}
        active={machine.id === active}
        checking={machine.id !== active && probes.of(machine.id).state === 'checking'}
        rejected={rescannable(connectionOf(machine), probes.of(machine.id))}
        onpick={() => onpick(machine.id)}
        onrescan={() => onrescan(machine.id)}
        onedit={() => onedit(machine.id)}
      />
    {/each}
  </ul>
  <div class="actions">
    <button class="action add" type="button" onclick={onadd} ontouchstart={() => {}}>
      <Icon name="plus" size={24} />
      Add machine
    </button>
    {#if !inDemo}
      <button class="action demo" type="button" onclick={ondemo} ontouchstart={() => {}}>
        <Icon name="play" size={24} />
        Try the demo
      </button>
    {/if}
  </div>
  <button class="spoken close" type="button" onclick={oncancel}>Close</button>
</Sheet>

<style>
  .heading {
    margin: 0;
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
  }

  .list {
    max-height: 50vh;
    margin: 0 calc(-1 * var(--inset-wide));
    padding: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }

  .actions {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--border);
  }

  .action {
    display: flex;
    align-items: center;
    gap: var(--inset-wide);
    min-height: 52px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    font: inherit;
    font-size: 16px;
    text-align: left;
  }

  .action:active {
    background: var(--hover);
  }

  :global(html.pointing) .action:hover {
    background: var(--hover);
  }

  .add {
    color: var(--accent);
  }

  .demo {
    color: var(--soft);
  }

  .close:focus-visible {
    position: static;
    width: auto;
    height: auto;
    min-height: 44px;
    overflow: visible;
    clip-path: none;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--soft);
    font: inherit;
    font-size: 16px;
  }
</style>
