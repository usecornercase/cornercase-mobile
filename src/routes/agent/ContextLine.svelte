<script lang="ts">
  import type { ContextLine } from '../../lib/contextUse'

  let { line, onopen }: { line: ContextLine; onopen: (from: HTMLElement) => void } = $props()
</script>

<button
  class="line"
  class:critical={line.severity === 'critical'}
  type="button"
  aria-label={line.spoken}
  onmousedown={(event) => event.preventDefault()}
  onclick={(event) => onopen(event.currentTarget)}
  ontouchstart={() => {}}
>
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle class="track" cx="8" cy="8" r="6" />
    <circle
      class="arc"
      cx="8"
      cy="8"
      r="6"
      pathLength="100"
      stroke-dasharray="{Math.min(100, line.percent)} 100"
      transform="rotate(-90 8 8)"
    />
  </svg>
  <span aria-hidden="true">{line.text}</span>
</button>

<style>
  .line {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 100%;
    padding: 0 var(--inset);
    border: 0;
    background: none;
    color: var(--waiting);
    font: inherit;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .line:focus-visible {
    outline-offset: -2px;
  }

  .line.critical {
    color: var(--failed);
  }

  .line:active {
    opacity: 0.7;
  }

  :global(html.pointing) .line:hover:not(:active) {
    opacity: 0.85;
  }

  circle {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }

  .track {
    stroke-opacity: 0.25;
  }

  .arc {
    stroke-linecap: round;
  }
</style>
