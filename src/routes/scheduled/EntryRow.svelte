<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import type { IconName } from '../../lib/ui/icons/shapes'

  let {
    title,
    sub,
    chip = null,
    emblem = null,
    failed = false,
    busy = false,
    dense = false,
    popup = false,
    mark,
    right,
    onclick,
  }: {
    title: string
    sub: string
    chip?: string | null
    emblem?: IconName | null
    failed?: boolean
    busy?: boolean
    dense?: boolean
    popup?: boolean
    mark?: Snippet
    right?: Snippet
    onclick?: (from: HTMLElement) => void
  } = $props()
</script>

{#snippet body()}
  {#if mark}
    <span class="mark">{@render mark()}</span>
  {:else if emblem !== null}
    <span class="emblem" class:failed aria-hidden="true"><Icon name={emblem} size={18} /></span>
  {/if}
  <span class="lines">
    <span class="title">{title}</span>
    <span class="sub">
      {#if chip !== null}<span class="chip">{chip}</span>{/if}<span class="text">{sub}</span>
    </span>
  </span>
  {#if right}
    <span class="right">{@render right()}</span>
  {/if}
{/snippet}

{#if onclick}
  <button
    class="row"
    class:dense
    type="button"
    aria-busy={busy ? 'true' : undefined}
    aria-haspopup={popup ? 'dialog' : undefined}
    onclick={(event) => onclick(event.currentTarget)}
    ontouchstart={() => {}}
  >
    {@render body()}
  </button>
{:else}
  <div class="row" class:dense>{@render body()}</div>
{/if}

<style>
  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--inset);
    width: 100%;
    min-height: 44px;
    padding: var(--gap) var(--inset);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  button.row:active {
    background: var(--hover);
  }

  :global(html.pointing) button.row:hover:not(:active) {
    background: var(--hover);
  }

  .emblem {
    box-sizing: border-box;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--panel);
    color: var(--soft);
  }

  .emblem.failed {
    border-color: color-mix(in srgb, var(--failed) 35%, transparent);
    color: var(--failed);
  }

  .mark {
    display: flex;
    flex: none;
    justify-content: center;
    width: 30px;
  }

  .dense .mark {
    width: 14px;
    margin-right: calc(var(--inset-wide) - var(--inset));
  }

  .lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .title,
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title {
    font-size: 17px;
  }

  .dense .title {
    font-size: inherit;
  }

  .sub {
    color: var(--muted);
    font-size: 13px;
  }

  .chip {
    margin-right: 6px;
    padding: 0 6px;
    border-radius: var(--radius-chip);
    background: var(--selected);
    color: var(--soft);
    font-size: 12px;
  }

  .right {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    align-items: flex-end;
    max-width: 45%;
    color: var(--muted);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .dense .right {
    display: block;
    min-width: 0;
    max-width: none;
    overflow: hidden;
    font-size: 13px;
    white-space: nowrap;
  }
</style>
