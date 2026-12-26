<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'
  import { LOCK_PX } from '../../lib/voice.svelte'

  let { x, y, risen }: { x: number; y: number; risen: number } = $props()
</script>

<div class="lock" aria-hidden="true" style:left="{x}px" style:top="{y}px" style:--risen="{risen}px">
  <Icon name="lock" size={20} />
  <span class="up" style:opacity={1 - risen / LOCK_PX}><Icon name="chevron-up" size={20} /></span>
</div>

<style>
  .lock {
    position: fixed;
    z-index: 1;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    width: 44px;
    height: 80px;
    padding: var(--inset) 0 var(--gap);
    border: 1px solid var(--edge);
    border-radius: 22px;
    background: var(--raised);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
    color: var(--text);
    pointer-events: none;
    transform: translateY(calc(-100% - 12px - var(--risen) / 4));
  }

  .up {
    display: flex;
    color: var(--muted);
    animation: rise 900ms ease-in-out infinite alternate;
  }

  @keyframes rise {
    to {
      transform: translateY(-6px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .up {
      animation: none;
    }
  }
</style>
