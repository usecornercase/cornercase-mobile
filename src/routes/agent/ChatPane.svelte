<script lang="ts">
  import type { Snippet } from 'svelte'
  import { dropped, followKeys, KeyboardTop } from '../../lib/keyboardTop.svelte'
  import { Keyboard } from '../../lib/terminal/keyboard.svelte'

  let {
    below = 0,
    topmost = false,
    children,
  }: {
    below?: number
    topmost?: boolean
    children: Snippet<[number | null, number, boolean]>
  } = $props()

  const keyboard = new Keyboard(globalThis)
  const keys = new KeyboardTop()
  const seen = $derived(keyboard.covered ? keyboard.height : null)
  const drop = $derived(seen === null ? 0 : dropped(seen, keys.top))

  $effect(() => keyboard.watch())
  $effect(() => keys.watch(globalThis))
  $effect(() => followKeys(document.documentElement))
</script>

<section
  class="agent"
  class:keyboard={seen !== null}
  class:topmost
  style:--below="{below}px"
  style:top={seen === null ? undefined : `${keyboard.offset}px`}
  style:height={seen === null ? undefined : `${seen}px`}
>
  {@render children(seen, drop, keyboard.open)}
  {#if seen !== null}
    <div class="floor" style:transform={drop > 0 ? `translateY(${drop}px)` : undefined}></div>
  {/if}
</section>

<style>
  .agent {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: calc(var(--below) + var(--inset)) var(--gutter) var(--inset-wide);
  }

  .keyboard {
    position: fixed;
    right: 0;
    left: var(--pane-left);
    min-height: 0;
    padding-top: calc(env(safe-area-inset-top) + var(--below) + var(--inset));
    padding-right: calc(env(safe-area-inset-right) + var(--gutter));
    padding-left: calc(var(--pane-safe-left) + var(--gutter));
  }

  .topmost {
    padding-top: var(--gap);
  }

  .keyboard.topmost {
    padding-top: calc(env(safe-area-inset-top) + var(--gap));
  }

  .floor {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    height: 100vh;
    background: var(--glass);
    pointer-events: none;
    will-change: transform;
  }
</style>
