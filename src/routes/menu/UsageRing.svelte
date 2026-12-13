<script lang="ts">
  import { footerLines, highest, severityTone } from '../../lib/usage'
  import type { UsageState } from '../../lib/usage.svelte'

  let { usage, onall }: { usage: UsageState; onall: () => void } = $props()

  const top = $derived(highest(footerLines(usage.accounts)))
</script>

{#if top !== null}
  <button
    class="ring {severityTone(top.severity)}"
    type="button"
    aria-label="Usage, {top.name} {top.percent}% {top.label}"
    onclick={onall}
    ontouchstart={() => {}}
  >
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <circle class="track" cx="14" cy="14" r="12" />
      <circle
        class="arc"
        cx="14"
        cy="14"
        r="12"
        pathLength="100"
        stroke-dasharray="{Math.min(100, top.percent)} 100"
        transform="rotate(-90 14 14)"
      />
    </svg>
    <span class="value">{top.percent}%</span>
  </button>
{/if}

<style>
  .ring {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 48px;
    min-height: 48px;
    margin-top: auto;
    padding: 0;
    border: 0;
    background: none;
  }

  .ring.done {
    color: var(--done);
  }

  .ring.waiting {
    color: var(--waiting);
  }

  .ring.failed {
    color: var(--failed);
  }

  .ring:active {
    opacity: 0.7;
  }

  :global(html.pointing) .ring:hover:not(:active) {
    opacity: 0.85;
  }

  circle {
    fill: none;
    stroke-width: 3.5;
  }

  .track {
    stroke: var(--selected);
  }

  .arc {
    stroke: currentColor;
    stroke-linecap: round;
  }

  .value {
    font-size: 11px;
    font-weight: 700;
  }
</style>
