<script lang="ts">
  import type { ConnectionView_Serialize } from '../bindings'
  import { heading } from '../connection'
  import { retryClock } from '../retryClock.svelte'
  import { Keyboard } from '../terminal/keyboard.svelte'
  import DemoTag from './DemoTag.svelte'
  import Icon from './Icon.svelte'
  import ToneDot from './ToneDot.svelte'

  let {
    connection,
    machineName,
    demo,
    height = $bindable(0),
    menuOpen = false,
    onmenu,
    onpick,
    onleave,
  }: {
    connection: ConnectionView_Serialize
    machineName: string
    demo: boolean
    height?: number
    menuOpen?: boolean
    onmenu?: () => void
    onpick?: (from: HTMLElement) => void
    onleave: () => void
  } = $props()

  const keyboard = new Keyboard(globalThis)
  const clock = retryClock(() => connection)

  const shown = $derived(heading(connection, machineName, clock.elapsed))
  const counting = $derived(connection.state === 'retrying')

  $effect(() => keyboard.watch())
</script>

{#snippet about(chosen: boolean)}
  <ToneDot tone={shown.tone} pulsing={shown.pulsing} />
  {#if demo}
    <DemoTag />
  {/if}
  <span class="lines">
    <span class="name">
      <span class="title">{shown.title}</span>
      {#if chosen}
        <span class="chevron"><Icon name="chevron-down" size={16} /></span>
      {/if}
    </span>
    {#if shown.text !== undefined}
      <span class="line text" aria-hidden={counting ? 'true' : undefined}>{shown.text}</span>
      {#if counting}
        <span class="spoken">Retrying</span>
      {/if}
    {/if}
    {#if shown.detail !== undefined}
      <span class="line detail">{shown.detail}</span>
    {/if}
  </span>
{/snippet}

<div class="connection" role="status" style:top={keyboard.covered ? `${keyboard.offset}px` : undefined}>
  <div class="row" bind:clientHeight={height}>
    {#if onmenu !== undefined}
      <button
        class="menu"
        type="button"
        aria-label="Menu"
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onclick={onmenu}
        ontouchstart={() => {}}
      >
        <Icon name="menu" size={24} />
      </button>
    {/if}
    {#if onpick !== undefined}
      <button
        class="machine"
        type="button"
        aria-haspopup="dialog"
        onclick={(event) => onpick(event.currentTarget)}
        ontouchstart={() => {}}
      >
        {@render about(true)}
      </button>
    {:else}
      <div class="machine quiet">{@render about(false)}</div>
    {/if}
    {#if demo}
      <button class="leave" type="button" onclick={onleave} ontouchstart={() => {}}>Leave demo</button>
    {/if}
  </div>
</div>

<style>
  .connection {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 5;
    padding-top: env(safe-area-inset-top);
    border-bottom: 1px solid var(--border);
    background: var(--veil);
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
  }

  :global(html.split) .connection {
    right: auto;
    box-sizing: border-box;
    width: var(--side);
    padding-left: env(safe-area-inset-left);
  }

  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: var(--gap) var(--inset-wide);
  }

  .menu {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    margin: calc(-1 * var(--gap)) 0 calc(-1 * var(--gap)) -10px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--accent);
  }

  .machine {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    min-height: 44px;
    margin: calc(-1 * var(--gap)) 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  .lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .title,
  .line {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .title {
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
  }

  .quiet .title {
    color: var(--soft);
    font-size: 15px;
    font-weight: 400;
  }

  .chevron {
    display: flex;
    flex: none;
    color: var(--soft);
  }

  .text {
    color: var(--soft);
    font-size: 13px;
  }

  .detail {
    color: var(--muted);
    font-size: 12px;
  }

  .leave {
    flex: none;
    min-height: 44px;
    margin: calc(-1 * var(--gap)) 0;
    padding: 0 var(--gap);
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: 14px;
  }

  .menu:active,
  button.machine:active,
  .leave:active {
    background: var(--hover);
  }

  :global(html.pointing) .menu:hover,
  :global(html.pointing) button.machine:hover,
  :global(html.pointing) .leave:hover {
    background: var(--hover);
  }
</style>
