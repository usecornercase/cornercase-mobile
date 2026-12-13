<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Shift } from '../backSwipe'
  import { hold } from './modal'

  let {
    open,
    pull,
    label,
    width = $bindable(0),
    onclose,
    children,
  }: {
    open: boolean
    pull: Shift
    label: string
    width?: number
    onclose: () => void
    children: Snippet
  } = $props()

  let panel = $state<HTMLElement | null>(null)

  const dragged = $derived(!open && pull.x > 0)
  const following = $derived(dragged && !pull.eased)

  $effect(() => {
    const node = panel
    if (open && node !== null) {
      return hold(node, () => onclose())
    }
  })
</script>

<div class="layer" class:shown={open || dragged} class:open>
  <button
    class="scrim"
    class:dragging={following}
    type="button"
    tabindex="-1"
    aria-hidden="true"
    style:opacity={dragged ? Math.min(1, pull.x / width) : undefined}
    onclick={onclose}
  ></button>
  <div
    class="panel"
    class:open
    class:dragging={following}
    style:transform={dragged ? `translateX(${Math.min(0, pull.x - width)}px)` : undefined}
    role="dialog"
    aria-modal="true"
    aria-label={label}
    tabindex="-1"
    bind:clientWidth={width}
    bind:this={panel}
  >
    {@render children()}
  </div>
</div>

<style>
  .layer {
    position: fixed;
    inset: 0;
    z-index: 7;
    visibility: hidden;
    transition: visibility 0s linear var(--sheet-out);
  }

  .layer.shown {
    visibility: visible;
    transition: none;
  }

  .scrim {
    position: absolute;
    inset: 0;
    padding: 0;
    border: 0;
    background: var(--veil);
    opacity: 0;
    touch-action: none;
    transition: opacity var(--sheet-out) cubic-bezier(0.33, 1, 0.68, 1);
  }

  .open .scrim {
    opacity: 1;
    transition-duration: var(--sheet-in);
  }

  .panel {
    display: flex;
    flex-direction: column;
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    box-sizing: border-box;
    width: calc(min(320px, 82vw) + env(safe-area-inset-left));
    padding: calc(env(safe-area-inset-top) + var(--inset)) var(--inset) calc(env(safe-area-inset-bottom) + var(--inset))
      calc(env(safe-area-inset-left) + var(--inset));
    overflow-y: auto;
    overscroll-behavior: contain;
    border-right: 1px solid var(--border);
    background: linear-gradient(var(--panel), var(--panel)), var(--glass);
    outline: none;
    transform: translateX(-100%);
    transition: transform var(--sheet-out) cubic-bezier(0.33, 1, 0.68, 1);
  }

  .panel.open {
    transform: none;
    transition: transform var(--sheet-in) cubic-bezier(0.22, 1, 0.36, 1);
  }

  .scrim.dragging,
  .panel.dragging {
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .layer,
    .scrim,
    .panel,
    .open .scrim,
    .panel.open {
      transition: none;
    }
  }
</style>
