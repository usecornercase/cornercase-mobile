<script lang="ts">
  import type { PullRequest_Serialize as PullRequest } from '../../lib/bindings'
  import { chip, colourOf } from '../../lib/pullRequest'
  import Icon from '../../lib/ui/Icon.svelte'

  let { pull, onopen }: { pull: PullRequest; onopen: () => void } = $props()

  const shown = $derived(chip(pull))
</script>

<button class="chip" type="button" aria-label={shown.spoken} onclick={onopen} ontouchstart={() => {}}>
  <span class="pill" aria-hidden="true">
    <span class="state" style:color={colourOf(shown.state)}><Icon name="git-pull-request" size={16} /></span>
    <span class="reference">{shown.reference}</span>
    {#if shown.detail !== null}
      <span class="divider"></span>
      <span class="dot" style:background={colourOf(shown.detail.tone)}></span>
      <span class="detail">{shown.detail.text}</span>
    {/if}
  </span>
</button>

<style>
  .chip {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0;
    border: none;
    background: none;
    font: inherit;
  }

  .pill {
    display: inline-flex;
    gap: var(--gap);
    align-items: center;
    height: 30px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--panel);
    font-size: 14px;
    white-space: nowrap;
  }

  .chip:active .pill,
  :global(html.pointing) .chip:hover .pill {
    background: var(--hover);
  }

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
