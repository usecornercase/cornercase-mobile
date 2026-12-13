<script lang="ts">
  import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
  import type { Shift } from '../../lib/backSwipe'
  import type { Nav } from '../../lib/layout.svelte'
  import type { EntryId } from '../../lib/menu'
  import { Keyboard } from '../../lib/terminal/keyboard.svelte'
  import type { UsageState } from '../../lib/usage.svelte'
  import Drawer from '../../lib/ui/Drawer.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Menu from './Menu.svelte'
  import Rail from './Rail.svelte'
  import UsageFooter from './UsageFooter.svelte'
  import UsageRing from './UsageRing.svelte'

  let {
    nav,
    open,
    pull,
    width = $bindable(0),
    popup,
    machineName,
    demo,
    connection,
    agents,
    todos,
    unread = 0,
    current,
    failed,
    usage,
    onclose,
    ontoggle,
    onmachines,
    onentry,
    onall,
  }: {
    nav: Nav
    open: boolean
    pull: Shift
    width?: number
    popup: boolean
    machineName: string
    demo: boolean
    connection: ConnectionView_Serialize
    agents: AgentRow[] | null
    todos: number
    unread?: number
    current: EntryId
    failed: number
    usage: UsageState | null
    onclose: () => void
    ontoggle: () => void
    onmachines: (from: HTMLElement | null) => void
    onentry: (id: EntryId) => void
    onall: () => void
  } = $props()

  const keyboard = new Keyboard(globalThis)

  $effect(() => keyboard.watch())
</script>

{#snippet menu(from: (card: HTMLElement) => HTMLElement | null)}
  <Menu
    {machineName}
    {demo}
    {connection}
    {agents}
    {todos}
    {unread}
    {current}
    {failed}
    onmachines={(card) => onmachines(from(card))}
    {onentry}
  />
{/snippet}

{#if nav !== 'drawer'}
  <div
    class="column"
    class:folded={nav === 'rail'}
    style:top={keyboard.covered ? `${keyboard.offset}px` : undefined}
    style:height={keyboard.covered ? `${keyboard.height}px` : undefined}
  >
    <button
      class="fold"
      type="button"
      aria-label="Menu"
      aria-haspopup={popup ? 'dialog' : undefined}
      aria-expanded={nav === 'sidebar' || open}
      onclick={ontoggle}
      ontouchstart={() => {}}
    >
      <Icon name="panel-left" size={20} />
    </button>
    {#if nav === 'rail'}
      <Rail {machineName} {demo} {connection} {agents} {todos} {unread} {current} {failed} {onmachines} {onentry} />
      {#if usage !== null}
        <UsageRing {usage} {onall} />
      {/if}
    {:else}
      {@render menu((card) => card)}
      {#if usage !== null}
        <UsageFooter {usage} {onall} />
      {/if}
    {/if}
  </div>
{/if}
{#if nav === 'drawer' || popup}
  <Drawer {open} {pull} label="Menu" bind:width {onclose}>
    {@render menu(() => null)}
    {#if usage !== null}
      <UsageFooter {usage} {onall} />
    {/if}
  </Drawer>
{/if}

<style>
  .column {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 2;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: var(--nav);
    padding: env(safe-area-inset-top) var(--inset) calc(env(safe-area-inset-bottom) + var(--inset))
      calc(env(safe-area-inset-left) + var(--inset));
    overflow-y: auto;
    overscroll-behavior: contain;
    border-right: 1px solid var(--border);
    background: var(--menu);
  }

  .column.folded {
    align-items: center;
    padding-right: 0;
    padding-left: env(safe-area-inset-left);
  }

  .fold {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    align-self: flex-end;
    width: 44px;
    height: 44px;
    margin-bottom: var(--gap);
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--accent);
  }

  .folded .fold {
    align-self: center;
  }

  .fold:active {
    background: var(--hover);
  }

  :global(html.pointing) .fold:hover {
    background: var(--hover);
  }
</style>
