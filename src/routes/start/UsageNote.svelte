<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import { startNote, type Share } from '../../lib/usage'

  let {
    accounts,
    agent,
    chosen,
    raised,
  }: { accounts: AccountUsage[]; agent: string; chosen: string; raised: boolean } = $props()

  const note = $derived(startNote(accounts, agent, chosen))
</script>

{#snippet percent(share: Share)}
  <span class:near={share.near}>{share.percent}%</span>
{/snippet}

{#if note !== null}
  <p class="note" class:raised>
    {#if note.shares.length > 0}
      {note.name}:
      {#each note.shares as share, index (index)}
        {index > 0 ? ', ' : ''}{@render percent(share)} of {share.of}
      {/each}
    {/if}
    {#each note.others as other, index (index)}
      {index > 0 || note.shares.length > 0 ? ' · ' : ''}{other.name} is at {@render percent(other.share)} of its
      {other.share.of}
    {/each}
  </p>
{/if}

<style>
  .note {
    margin: 0;
    padding-bottom: 22px;
    color: var(--muted);
    font-size: 13px;
  }

  .note.raised {
    margin-top: calc(-16px - var(--gap));
  }

  .near {
    color: var(--waiting);
  }
</style>
