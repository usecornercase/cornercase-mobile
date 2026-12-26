<script lang="ts">
  import { ToastPull } from '../toastPull.svelte'
  import type { Action, Shown } from '../toasts'
  import Glass from './Glass.svelte'
  import { dropIn, fadeOut } from './motion'

  let {
    items,
    ondismiss,
    onhold,
    onrelease,
    below = 0,
  }: {
    items: Shown[]
    ondismiss: (id: number) => void
    onhold: (id: number) => void
    onrelease: (id: number) => void
    below?: number
  } = $props()

  const pull = new ToastPull(() => ({ dismiss: ondismiss, hold: onhold, release: onrelease }))

  const press = (event: PointerEvent, id: number) => {
    if (event.isPrimary && event.button === 0) {
      pull.press(id, event.pointerId, event.clientY)
    }
  }

  const move = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    if (pull.move(event.pointerId, event.clientY)) {
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  const acted = (id: number, action: Action) => {
    ondismiss(id)
    action.run()
  }
</script>

<div class="toasts" style:--below="{below}px" aria-live="polite">
  {#each items as toast (toast.id)}
    <div
      class="toast {toast.level}"
      class:pulled={pull.follows(toast.id)}
      role="presentation"
      style:transform={pull.shiftOf(toast.id) < 0 ? `translateY(${pull.shiftOf(toast.id)}px)` : undefined}
      style:opacity={pull.shiftOf(toast.id) < 0 ? pull.fadeOf(toast.id) : undefined}
      onpointerdown={(event) => press(event, toast.id)}
      onpointermove={move}
      onpointerup={(event) => pull.lift(event.pointerId)}
      onpointercancel={(event) => pull.settle(event.pointerId)}
      onpointerleave={(event) => pull.settle(event.pointerId)}
      onfocusin={toast.action ? () => onhold(toast.id) : undefined}
      onfocusout={toast.action ? () => onrelease(toast.id) : undefined}
      in:dropIn
      out:fadeOut
    >
      <Glass>
        <div class="row">
          <button class="body" type="button" onclick={() => ondismiss(toast.id)} ontouchstart={() => {}}>
            <span class="bar"></span>
            <span class="text">{toast.message}</span>
            {#if toast.count > 1}
              <span class="count">×{toast.count}</span>
            {/if}
          </button>
          {#if toast.action}
            {@const action = toast.action}
            <button class="action" type="button" onclick={() => acted(toast.id, action)} ontouchstart={() => {}}>
              {action.label}
            </button>
          {/if}
        </div>
      </Glass>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    top: 0;
    left: var(--pane-left);
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--gap);
    padding: calc(env(safe-area-inset-top) + var(--below) + var(--gap)) var(--inset-wide) 0;
    pointer-events: none;
  }

  .toast {
    width: 100%;
    max-width: 520px;
    pointer-events: auto;
    touch-action: none;
    transition:
      transform 120ms ease-out,
      opacity 120ms ease-out;
  }

  .toast.pulled {
    transition: none;
  }

  .row {
    display: flex;
    align-items: stretch;
  }

  .body {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 10px 14px;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  .action {
    flex: none;
    min-width: 44px;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: 15px;
    font-weight: 600;
  }

  .action:active {
    background: var(--hover);
  }

  :global(html.pointing) .action:hover:not(:active) {
    background: var(--hover);
  }

  .bar {
    flex: none;
    width: 3px;
    height: 18px;
    border-radius: 999px;
  }

  .info .bar {
    background: var(--accent);
    box-shadow: 0 0 8px rgb(116 163 255 / 0.6);
  }

  .error .bar {
    background: var(--failed);
    box-shadow: 0 0 8px rgb(255 107 139 / 0.6);
  }

  .text {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .count {
    flex: none;
    padding: 0 6px;
    border-radius: var(--radius-chip);
    background: var(--selected);
    color: var(--muted);
    font-size: 12px;
  }

  @media (prefers-reduced-motion: reduce) {
    .toast {
      transition: none;
    }
  }
</style>
