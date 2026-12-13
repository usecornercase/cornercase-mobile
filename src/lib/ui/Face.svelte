<script lang="ts">
  import { faceOf } from '../face'
  import StatusDot from './StatusDot.svelte'

  let { id, size = 44, working = false }: { id: string; size?: number; working?: boolean } = $props()

  const face = $derived(faceOf(id))
  const mark = $derived(Math.round((size * 16) / 44))
</script>

<span class="face" style:--size="{size}px" aria-hidden="true">
  <span class="blob" style:background="linear-gradient(160deg, {face.lit}, {face.body})">
    <span class="eye left"></span>
    <span class="eye right"></span>
  </span>
  {#if working}
    <span class="mark"><StatusDot status="working" size={mark} /></span>
  {/if}
</span>

<style>
  .face {
    position: relative;
    display: inline-flex;
    flex: none;
    width: var(--size);
    height: var(--size);
  }

  .blob {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: calc(var(--size) * 0.5) calc(var(--size) * 0.46) calc(var(--size) * 0.5) calc(var(--size) * 0.42);
  }

  .eye {
    position: absolute;
    top: calc(var(--size) * 0.34);
    width: calc(var(--size) * 0.12);
    height: calc(var(--size) * 0.22);
    border-radius: 999px;
    background: rgb(18 18 23 / 0.86);
  }

  .left {
    left: calc(var(--size) * 0.3);
  }

  .right {
    left: calc(var(--size) * 0.58);
  }

  .mark {
    position: absolute;
    right: -2px;
    bottom: -2px;
    display: flex;
    padding: 1px;
    border-radius: 50%;
    background: var(--glass);
  }
</style>
