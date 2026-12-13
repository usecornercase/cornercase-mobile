<script lang="ts">
  let { percent, near }: { percent: number; near: boolean } = $props()
</script>

<span class="meter" aria-hidden="true">
  <span class="fill" class:near style:width="{Math.min(100, percent)}%"></span>
</span>

<style>
  .meter {
    display: block;
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--selected);
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
  }

  .fill.near {
    background: var(--waiting);
  }
</style>
