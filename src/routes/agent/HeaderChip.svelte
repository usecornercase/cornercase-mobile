<script lang="ts">
  import type { Snippet } from 'svelte'

  let { label, onopen, children }: { label: string; onopen: (from: HTMLElement) => void; children: Snippet } = $props()
</script>

<button class="chip" type="button" aria-label={label} onclick={(event) => onopen(event.currentTarget)} ontouchstart={() => {}}>
  <span class="pill" aria-hidden="true">
    {@render children()}
  </span>
</button>

<style>
  .chip {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0;
    border: none;
    background: none;
    font: inherit;
  }

  .pill {
    display: inline-flex;
    gap: var(--gap);
    align-items: center;
    height: 30px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--panel);
    font-size: 14px;
    white-space: nowrap;
  }

  .chip:active .pill,
  :global(html.pointing) .chip:hover .pill {
    background: var(--hover);
  }
</style>
