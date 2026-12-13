<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import { startNote, type Share } from '../../lib/usage'

  let { accounts, agent, chosen }: { accounts: AccountUsage[]; agent: string; chosen: string } = $props()

  const note = $derived(startNote(accounts, agent, chosen))
</script>

{#snippet percent(share: Share)}
  <span class:near={share.near}>{share.percent}%</span>
{/snippet}

{#if note !== null}
  <p class="note">
    {#if note.shares.length > 0}
      {note.name}:
      {#each note.shares as share, index (index)}
        {index > 0 ? ', ' : ''}{@render percent(share)} of {share.of}
      {/each}
    {/if}
    {#each note.others as other, index (other.name)}
      {index > 0 || note.shares.length > 0 ? ' · ' : ''}{other.name} is at {@render percent(other.share)} of its
      {other.share.of}
    {/each}
  </p>
{/if}

<style>
  .note {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .near {
    color: var(--waiting);
  }
</style>
