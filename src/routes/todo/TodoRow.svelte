<script lang="ts">
  import type { TodoItem_Serialize as TodoItem } from '../../lib/bindings'
  import Icon from '../../lib/ui/Icon.svelte'

  let {
    item,
    ticked,
    resting,
    oncheck,
    onedit,
    onstart,
  }: {
    item: TodoItem
    ticked: boolean
    resting: boolean
    oncheck: () => void
    onedit: () => void
    onstart?: () => void
  } = $props()
</script>

<li class="row" class:ticked>
  <button
    class="box"
    type="button"
    role="checkbox"
    aria-checked={ticked}
    aria-label={item.text}
    disabled={resting}
    onclick={oncheck}
    ontouchstart={() => {}}
  >
    <span class="ring">
      {#if ticked}<Icon name="check" size={14} />{/if}
    </span>
  </button>
  <button
    class="text"
    type="button"
    aria-label="Edit: {item.text}"
    disabled={resting || ticked !== item.done}
    onclick={onedit}
    ontouchstart={() => {}}
  >
    {item.text}
  </button>
  {#if onstart !== undefined}
    <button
      class="start"
      class:hidden={ticked}
      type="button"
      aria-label="Start an agent with: {item.text}"
      disabled={resting || ticked}
      onclick={onstart}
      ontouchstart={() => {}}
    >
      <Icon name="play" size={18} />
    </button>
  {/if}
</li>

<style>
  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 1px;
    min-height: 52px;
    margin: 0 calc(-1 * var(--gutter));
    padding: 4px calc(var(--gutter) - 8px) 4px calc(var(--gutter) - 11px);
    border-bottom: 1px solid var(--border);
  }

  .box,
  .start {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
  }

  .box:active,
  .text:active,
  .start:active {
    background: var(--hover);
  }

  :global(html.pointing) .box:hover:not(:disabled),
  :global(html.pointing) .text:hover:not(:disabled),
  :global(html.pointing) .start:hover:not(:disabled) {
    background: var(--hover);
  }

  .box:disabled,
  .start:disabled {
    opacity: 0.5;
  }

  .ring {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border: 1.5px solid var(--faint);
    border-radius: 50%;
  }

  .ticked .ring {
    border-color: var(--done);
    background: var(--done);
    color: var(--glass);
  }

  .text {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 16px;
    line-height: 21px;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .ticked .text {
    color: var(--muted);
    text-decoration: line-through;
  }

  .start {
    color: var(--accent);
  }

  .start.hidden {
    visibility: hidden;
  }
</style>
