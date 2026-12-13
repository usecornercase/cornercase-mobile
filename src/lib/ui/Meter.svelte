<script lang="ts">
  let { percent, tone = 'accent' }: { percent: number; tone?: 'accent' | 'done' | 'waiting' | 'failed' } = $props()
</script>

<span class="meter" aria-hidden="true">
  <span
    class="fill"
    class:done={tone === 'done'}
    class:waiting={tone === 'waiting'}
    class:failed={tone === 'failed'}
    style:width="{Math.min(100, percent)}%"
  ></span>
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

  .fill.done {
    background: var(--done);
  }

  .fill.waiting {
    background: var(--waiting);
  }

  .fill.failed {
    background: var(--failed);
  }
</style>
