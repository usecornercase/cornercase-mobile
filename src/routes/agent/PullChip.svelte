<script lang="ts">
  import type { PullRequest_Serialize as PullRequest } from '../../lib/bindings'
  import { chip, colourOf } from '../../lib/pullRequest'
  import Icon from '../../lib/ui/Icon.svelte'
  import HeaderChip from './HeaderChip.svelte'

  let { pull, onopen }: { pull: PullRequest; onopen: () => void } = $props()

  const shown = $derived(chip(pull))
</script>

<HeaderChip label={shown.spoken} onopen={() => onopen()}>
  <span class="state" style:color={colourOf(shown.state)}><Icon name="git-pull-request" size={16} /></span>
  <span class="reference">{shown.reference}</span>
  {#if shown.detail !== null}
    <span class="divider"></span>
    <span class="dot" style:background={colourOf(shown.detail.tone)}></span>
    <span class="detail">{shown.detail.text}</span>
  {/if}
</HeaderChip>

<style>
  .state {
    display: flex;
  }

  .reference {
    color: var(--text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .divider {
    width: 1px;
    height: 14px;
    background: var(--border);
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .detail {
    color: var(--soft);
  }
</style>
