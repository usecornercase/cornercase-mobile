<script lang="ts">
  import Icon from './Icon.svelte'
  import type { IconName } from './icons/shapes'

  let {
    label,
    icon,
    size = 24,
    turn = 0,
    armed = false,
    busy = false,
    disabled = false,
    dot = null,
    onmousedown,
    onclick,
  }: {
    label: string
    icon: IconName
    size?: number
    turn?: number
    armed?: boolean
    busy?: boolean
    disabled?: boolean
    dot?: string | null
    onmousedown?: (event: MouseEvent) => void
    onclick: () => void
  } = $props()
</script>

<button
  class="tool"
  class:turning={turn !== 0}
  class:armed
  type="button"
  aria-label={label}
  {disabled}
  aria-busy={busy ? 'true' : undefined}
  style:--turn={turn === 0 ? undefined : `${turn}deg`}
  {onmousedown}
  {onclick}
  ontouchstart={() => {}}
>
  <Icon name={icon} {size} />
  {#if dot !== null}
    <span class="dot" style:background={dot}></span>
  {/if}
</button>

<style>
  .tool {
    position: relative;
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
    color: var(--accent);
  }

  .tool:active {
    background: var(--hover);
  }

  :global(html.pointing) .tool:not(:disabled):hover {
    background: var(--hover);
  }

  .armed {
    background: var(--hover);
  }

  .tool :global(svg) {
    transform: rotate(var(--turn, 0deg));
    transition: transform 180ms;
  }

  .turning :global(svg) {
    transition: none;
  }

  .tool[aria-busy='true'] :global(svg) {
    animation: turn 900ms linear infinite reverse;
  }

  @keyframes turn {
    from {
      transform: rotate(0deg);
    }

    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tool :global(svg) {
      transition: none;
    }

    .tool[aria-busy='true'] :global(svg) {
      animation: none;
    }
  }

  .dot {
    position: absolute;
    top: 9px;
    right: 9px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--glass);
  }

  .tool:disabled {
    color: var(--faint);
    background: none;
  }

  .tool[aria-busy='true'] {
    color: var(--accent);
  }

  @media (prefers-reduced-motion: reduce) {
    .tool[aria-busy='true'] {
      color: var(--faint);
    }
  }
</style>
