<script lang="ts">
  import type { PullRequest_Serialize as PullRequest } from '../../lib/bindings'
  import { colourOf, mark } from '../../lib/pullRequest'

  let { pull }: { pull: PullRequest } = $props()

  const shown = $derived(mark(pull))
</script>

<span class="pull" role="img" aria-label={shown.spoken} style:color={colourOf(shown.tone)}>
  <span class="text" class:struck={shown.struck} aria-hidden="true">{shown.text}</span>
</span>

<style>
  .pull {
    display: inline-flex;
    flex: none;
    padding: 1px 6px;
    border-radius: var(--radius-chip);
    background: color-mix(in srgb, currentColor 14%, transparent);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .struck {
    text-decoration: line-through;
  }
</style>
