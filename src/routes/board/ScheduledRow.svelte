<script lang="ts">
  import { span } from '../../lib/board'
  import { boardLine, whenOf, type Entry } from '../../lib/scheduled'
  import StatusDot from '../../lib/ui/StatusDot.svelte'

  let { entry, now, onopen }: { entry: Entry; now: number; onopen: () => void } = $props()
</script>

<button class="row" type="button" onclick={onopen} ontouchstart={() => {}}>
  <span class="mark"><StatusDot status="failed" /></span>
  <span class="lines">
    <span class="title">{entry.label}</span>
    <span class="place">{boardLine(entry, now)}</span>
  </span>
  <span class="time">{span(now - whenOf(entry))}</span>
</button>

<style>
  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--inset);
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: var(--gap) var(--inset);
    border: none;
    border-radius: var(--radius-control);
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  .row:active {
    background: var(--hover);
  }

  :global(html.pointing) .row:hover:not(:active) {
    background: var(--hover);
  }

  .mark {
    display: flex;
    flex: none;
    justify-content: center;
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
  .place {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place {
    color: var(--muted);
    font-size: 13px;
  }

  .time {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
