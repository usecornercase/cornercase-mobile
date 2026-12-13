<script lang="ts">
  import type { Bot_Serialize as Bot } from '../../lib/bindings'
  import { listTime, preview, rowName, thinking } from '../../lib/bots'
  import Face from '../../lib/ui/Face.svelte'

  let { bot, now, onopen }: { bot: Bot; now: number; onopen: () => void } = $props()

  const fresh = $derived(bot.unread > 0)
</script>

<li class="item">
  <button class="row" class:fresh type="button" aria-label={rowName(bot)} onclick={onopen} ontouchstart={() => {}}>
    <Face id={bot.id} working={thinking(bot)} />
    <span class="body">
      <span class="headline">
        <span class="name">{bot.name}</span>
        {#if bot.last !== null}
          <span class="time">{listTime(bot.last.at, now)}</span>
        {/if}
      </span>
      <span class="summary">
        <span class="preview">{preview(bot)}</span>
        {#if fresh}
          <span class="dot"></span>
        {/if}
      </span>
    </span>
  </button>
</li>

<style>
  .item {
    margin: 0 calc(-1 * var(--gutter));
    border-bottom: 1px solid var(--border);
  }

  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 64px;
    padding: 10px var(--gutter);
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .row:active {
    background: var(--hover);
  }

  :global(html.pointing) .row:hover {
    background: var(--hover);
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .headline,
  .summary {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-width: 0;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--text);
    font-size: 16px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .time {
    flex: none;
    color: var(--muted);
    font-size: 13px;
  }

  .preview {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 14px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fresh .preview {
    color: var(--text);
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--brand);
  }
</style>
