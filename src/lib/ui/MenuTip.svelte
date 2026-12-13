<script lang="ts">
  import Icon from './Icon.svelte'
  import { dropIn, fadeOut } from './motion'

  let { text, below, ondismiss }: { text: string; below: number; ondismiss: () => void } = $props()
</script>

<div class="tip" role="status" style:--below="{below}px" in:dropIn out:fadeOut>
  <span class="arrow"></span>
  <p class="text">{text}</p>
  <button class="dismiss" type="button" aria-label="Dismiss" onclick={ondismiss} ontouchstart={() => {}}>
    <Icon name="x" size={18} />
  </button>
</div>

<style>
  .tip {
    position: fixed;
    top: calc(env(safe-area-inset-top) + var(--below) + 6px);
    left: calc(env(safe-area-inset-left) + var(--inset));
    z-index: 6;
    box-sizing: border-box;
    display: flex;
    align-items: flex-start;
    width: max-content;
    max-width: min(280px, calc(100vw - env(safe-area-inset-left) - 2 * var(--inset) - 88px));
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--raised);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
  }

  :global(html.split) .tip {
    max-width: min(280px, calc(var(--side) - env(safe-area-inset-left) - 2 * var(--inset) - 88px));
  }

  .arrow {
    position: absolute;
    top: -7px;
    left: 10px;
    width: 12px;
    height: 12px;
    border-top: 1px solid var(--border);
    border-left: 1px solid var(--border);
    background: var(--raised);
    transform: rotate(45deg);
  }

  .text {
    margin: 0;
    padding: var(--inset) 0 var(--inset) var(--inset-wide);
    color: var(--text);
    font-size: 15px;
    line-height: 1.35;
  }

  .dismiss {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    border-radius: var(--radius-card);
    background: none;
    color: var(--muted);
  }

  .dismiss:active {
    background: var(--hover);
  }

  :global(html.pointing) .dismiss:hover {
    background: var(--hover);
  }
</style>
