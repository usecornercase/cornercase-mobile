<script lang="ts">
  import Icon from './Icon.svelte'
  import type { IconName } from './icons/shapes'

  let {
    icon,
    title,
    lines,
    tone = 'accent',
    snug = false,
  }: {
    icon: IconName
    title: string
    lines: string[]
    tone?: 'accent' | 'waiting' | 'brand'
    snug?: boolean
  } = $props()
</script>

<div class="page" class:snug>
  <div class="disc" class:waiting={tone === 'waiting'} class:brand={tone === 'brand'}>
    <Icon name={icon} size={tone === 'brand' ? 28 : 24} />
  </div>
  <h2 class="title">{title}</h2>
  {#each lines as line, index (index)}
    <p class="line">{line}</p>
  {/each}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 40px var(--inset-card) var(--inset-card);
    text-align: center;
  }

  .snug {
    padding-top: var(--inset-card);
  }

  .disc {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 52px;
    height: 52px;
    margin-bottom: 4px;
    border: 1px solid rgb(43 123 255 / 0.35);
    border-radius: 50%;
    background: rgb(0 95 255 / 0.16);
    color: var(--accent);
  }

  .waiting {
    border-color: transparent;
    background: color-mix(in srgb, var(--waiting) 16%, transparent);
    color: var(--waiting);
  }

  .brand {
    width: 64px;
    height: 64px;
    border-color: transparent;
    background: var(--brand);
    box-shadow: 0 0 24px rgb(0 95 255 / 0.45);
    color: var(--on-brand);
  }

  .title {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
  }

  .line {
    max-width: 470px;
    margin: 0;
    color: var(--soft);
    font-size: 16px;
    line-height: 1.4;
    text-wrap: pretty;
  }
</style>
