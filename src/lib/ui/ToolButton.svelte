<script lang="ts">
  import Icon from './Icon.svelte'
  import type { IconName } from './icons/shapes'

  let {
    label,
    icon,
    size = 24,
    disabled = false,
    dot = null,
    onmousedown,
    onclick,
  }: {
    label: string
    icon: IconName
    size?: number
    disabled?: boolean
    dot?: string | null
    onmousedown?: (event: MouseEvent) => void
    onclick: () => void
  } = $props()
</script>

<button class="tool" type="button" aria-label={label} {disabled} {onmousedown} {onclick} ontouchstart={() => {}}>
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
</style>
