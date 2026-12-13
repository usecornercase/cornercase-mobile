<script lang="ts">
  import type { ContextChip } from '../../lib/contextUse'
  import Icon from '../../lib/ui/Icon.svelte'
  import HeaderChip from './HeaderChip.svelte'

  let { chip, onopen }: { chip: ContextChip; onopen: (from: HTMLElement) => void } = $props()
</script>

<HeaderChip label={chip.spoken} {onopen}>
  <span class="gauge"><Icon name="circle-gauge" size={16} /></span>
  <span class="name">Context</span>
  <span class="value" class:near={chip.near}>{chip.value}</span>
</HeaderChip>

<style>
  .gauge {
    display: flex;
    color: var(--muted);
  }

  .name {
    color: var(--soft);
  }

  .value {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .value.near {
    color: var(--waiting);
  }
</style>
