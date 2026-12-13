<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage, Limit_Serialize as Limit } from '../../lib/bindings'
  import Glass from '../../lib/ui/Glass.svelte'
  import Meter from '../../lib/ui/Meter.svelte'
  import ToneDot from '../../lib/ui/ToneDot.svelte'
  import { ago, cardName, resets, severityTone } from '../../lib/usage'

  let {
    account,
    on,
    now,
    level = 2,
  }: { account: AccountUsage; on: string | null; now: number; level?: 2 | 3 } = $props()

  const name = $derived(cardName(account))
  const unasked = $derived(account.read_at === null && account.error === null && !account.loading)

  const value = (limit: Limit) => {
    const until = resets(limit.resets_at, now)
    return until === '' ? `${limit.percent}%` : `${limit.percent}% · ${until}`
  }
</script>

<section aria-label={name}>
  <Glass>
    <div class="inside">
      <div class="head">
        {#if account.active}<ToneDot tone="done" />{/if}
        <svelte:element this={`h${level}`} class="name">
          {name}{#if account.active}<span class="spoken">, agents start with it</span>{/if}
        </svelte:element>
        {#if account.plan !== null}<span class="plan">{account.plan}</span>{/if}
        <span class="age">{account.loading ? 'reading…' : ago(account.read_at, now)}</span>
      </div>
      {#if on !== null}<p class="note">{on}</p>{/if}
      {#if account.error !== null}<p class="error">Usage unavailable: {account.error}</p>{/if}
      {#if account.limits.length > 0}
        <ul class="limits">
          {#each account.limits as limit (limit.label)}
            {@const tone = severityTone(limit.severity)}
            <li class={tone}>
              <span class="row">
                <span class="label">{limit.label}</span>
                <span class="value">{value(limit)}</span>
              </span>
              <Meter percent={limit.percent} {tone} />
            </li>
          {/each}
        </ul>
      {:else if unasked}
        <p class="note">Not asked yet</p>
      {/if}
      {#if account.notice !== null}<p class="note">{account.notice}</p>{/if}
      {#if account.extra !== null}<p class="note">{account.extra}</p>{/if}
    </div>
  </Glass>
</section>

<style>
  .inside {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: var(--inset-wide);
  }

  .head {
    display: flex;
    align-items: baseline;
    gap: var(--gap);
  }

  .head > :global(.dot) {
    align-self: center;
  }

  .name {
    min-width: 0;
    margin: 0;
    color: var(--text);
    font-size: 16px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .plan {
    color: var(--muted);
    font-size: 14px;
  }

  .plan::first-letter {
    text-transform: uppercase;
  }

  .age {
    flex: none;
    margin-left: auto;
    color: var(--muted);
    font-size: 13px;
  }

  .limits {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--gap);
    margin-bottom: 6px;
    color: var(--soft);
    font-size: 14px;
  }

  .value {
    flex: none;
  }

  .waiting .value {
    color: var(--waiting);
  }

  .failed .value {
    color: var(--failed);
  }

  .note,
  .error {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .error {
    color: var(--failed);
    overflow-wrap: anywhere;
  }
</style>
