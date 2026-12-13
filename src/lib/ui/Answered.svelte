<script lang="ts">
  import Icon from './Icon.svelte'

  let { name, line }: { name: string; line: string | null } = $props()
</script>

<div class="answered" role="status">
  <span class="icon"><Icon name="check" size={20} /></span>
  <div class="words">
    <p class="title">{name} answered</p>
    {#if line !== null}
      <p class="line">{line}</p>
    {/if}
  </div>
</div>

<style>
  .answered {
    display: flex;
    align-items: flex-start;
    gap: var(--inset);
    padding: var(--inset);
    border: 1px solid color-mix(in srgb, var(--done) 35%, transparent);
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--done) 10%, transparent);
  }

  .icon {
    display: flex;
    color: var(--done);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    margin: 0;
    color: var(--text);
    font-size: 16px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .line {
    margin: 0;
    color: var(--soft);
    font-size: 14px;
  }
</style>
