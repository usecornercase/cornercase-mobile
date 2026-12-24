<script lang="ts">
  import { tick, type Snippet } from 'svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'

  let {
    below = 0,
    seen = null,
    drop = 0,
    typing = false,
    foot = $bindable(null),
    canSend,
    sending,
    onsend,
    brim,
    above,
    lead,
    children,
  }: {
    below?: number
    seen?: number | null
    drop?: number
    typing?: boolean
    foot?: HTMLElement | null
    canSend: boolean
    sending: boolean
    onsend: () => void
    brim?: Snippet
    above?: Snippet
    lead?: Snippet
    children: Snippet
  } = $props()

  const resting = $derived(!canSend && !sending)

  const send = async () => {
    onsend()
    await tick()
    if (typing) {
      foot?.querySelector('textarea')?.blur()
    }
  }
</script>

<div
  class="composer"
  class:keyboard={seen !== null}
  class:leaving={drop > 0}
  class:brimmed={brim !== undefined}
  style:--below="{below}px"
  style:--seen={seen === null ? undefined : `${seen}px`}
  style:transform={drop > 0 ? `translateY(${drop}px)` : undefined}
  bind:this={foot}
>
  {#if brim !== undefined}
    <div class="brim">{@render brim()}</div>
  {/if}
  {@render above?.()}
  <div class="capsule">
    {@render lead?.()}
    <div class="field" class:alone={lead === undefined}>
      {@render children()}
    </div>
    <button
      class="send"
      class:lit={canSend}
      type="button"
      aria-label="Send"
      disabled={!canSend}
      aria-disabled={resting ? 'true' : undefined}
      aria-busy={sending ? 'true' : undefined}
      onmousedown={(event) => event.preventDefault()}
      onclick={() => void send()}
      ontouchstart={() => {}}
    >
      <span class="disc">
        {#if sending}
          <Spinner />
        {:else}
          <Icon name="arrow-up" size={20} />
        {/if}
      </span>
    </button>
  </div>
</div>

<style>
  .composer {
    position: sticky;
    bottom: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    max-height: calc(var(--seen, 100dvh) - env(safe-area-inset-top) - var(--below) - var(--over-composer));
    overflow-y: auto;
    overscroll-behavior: contain;
    margin: 0 calc(-1 * var(--gutter)) calc(-1 * var(--inset-wide) - env(safe-area-inset-bottom));
    padding: var(--gap) var(--gutter) calc(var(--inset-wide) + env(safe-area-inset-bottom));
    background: var(--glass);
    --over-composer: 132px;
  }

  .brimmed {
    margin-top: calc(-1 * var(--inset-wide));
    padding-top: 0;
    --over-composer: calc(132px - var(--inset-wide));
  }

  .brim {
    display: flex;
    flex: none;
    height: calc(var(--inset-wide) + var(--gap));
    margin-bottom: calc(-1 * var(--gap));
  }

  .keyboard {
    margin-bottom: calc(-1 * var(--inset-wide));
    padding-bottom: var(--inset-wide);
    will-change: transform;
  }

  .leaving :global(textarea) {
    caret-color: transparent;
  }

  .capsule {
    display: flex;
    flex: none;
    align-items: flex-end;
    border: 1px solid var(--edge);
    border-radius: var(--radius-sheet);
    background: var(--field);
  }

  .capsule:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 32%, transparent);
  }

  .field {
    flex: 1;
    min-width: 0;
  }

  .alone {
    padding-left: var(--inset);
  }

  .send {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
  }

  .disc {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--hover);
    color: var(--faint);
  }

  .lit .disc {
    background: var(--brand);
    color: var(--on-brand);
  }

  .lit:active .disc {
    background: var(--brand-hover);
  }

  :global(html.pointing) .lit:hover:not(:active) .disc {
    filter: brightness(1.1);
  }
</style>
