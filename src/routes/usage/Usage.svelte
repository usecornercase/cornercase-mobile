<script lang="ts">
  import { untrack } from 'svelte'
  import type {
    AccountUsage_Serialize as AccountUsage,
    MachineUsage_Serialize as MachineUsage,
  } from '../../lib/bindings'
  import Button from '../../lib/ui/Button.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import ToneDot from '../../lib/ui/ToneDot.svelte'
  import { asked, listed, machineNote } from '../../lib/usage'
  import type { Scope, UsageState } from '../../lib/usage.svelte'
  import AccountCard from './AccountCard.svelte'

  const TICK_MS = 30_000

  let {
    usage,
    machineName,
    connected,
    backTo,
    onback,
    scope = $bindable('machine'),
    now: given,
  }: {
    usage: UsageState
    machineName: string
    connected: boolean
    backTo: string | null
    onback: () => void
    scope?: Scope
    now?: number
  } = $props()

  let clock = $state(Date.now())

  $effect(() => {
    if (given === undefined) {
      const timer = setInterval(() => (clock = Date.now()), TICK_MS)
      return () => clearInterval(timer)
    }
  })

  $effect(() => {
    const wanted = scope
    if (connected) {
      untrack(() => void usage.load(wanted))
    }
  })

  const now = $derived(given ?? clock)
  const shown = $derived(usage.of(scope))
  const read = $derived(shown.usage)
  const every = $derived(scope === 'every')
  const linked = $derived(every && read !== null ? read.machines : [])
  const rows = $derived(read === null ? [] : [...read.accounts, ...linked.flatMap((machine) => machine.accounts)])
  const answering = $derived(linked.filter((machine) => machine.read_at !== null).map((machine) => machine.name))
  const where = $derived(listed([machineName, ...answering]))

  const onOf = (account: AccountUsage, shelf: string) =>
    account.also_on.length === 0 ? null : `on ${[shelf, ...account.also_on].join(', ')}`

  const retry = () => void usage.retry(scope)
</script>

{#snippet cards(accounts: AccountUsage[], shelf: string)}
  {#if accounts.length === 0}
    <p class="note">No plan limits on this machine.</p>
  {:else}
    <div class="cards">
      {#each accounts as account (`${account.agent}/${account.account}`)}
        <AccountCard {account} on={onOf(account, shelf)} {now} level={every ? 3 : 2} />
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet machine(other: MachineUsage)}
  {@const note = machineNote(other, now)}
  <section class="part" aria-label={other.name}>
    <h2 class="shelf">
      {other.name}{#if note.beside !== ''}<span class="beside">{note.beside}</span>{/if}
    </h2>
    {#if note.under !== null}<p class="note">{note.under}</p>{/if}
    {#if !note.hidden}{@render cards(other.accounts, other.name)}{/if}
  </section>
{/snippet}

<section class="screen">
  <NavBar {backTo} title="Usage" {onback} topmost measure="column">
    {#snippet right()}
      {#if shown.reading && read !== null}
        <span class="busy"><Spinner /></span>
      {/if}
    {/snippet}
  </NavBar>
  <Segmented
    label="Whose limits"
    options={[
      ['machine', machineName],
      ['every', 'Every machine'],
    ]}
    bind:value={scope}
  />
  {#if read === null}
    {#if shown.error !== null}
      <div class="failed">
        <p class="note reason">{shown.error}</p>
        <Button tone="plain" onclick={retry}>Try again</Button>
      </div>
    {:else if shown.reading}
      <p class="note"><Spinner />Reading the limits…</p>
    {/if}
  {:else}
    {#if shown.error !== null}
      <p class="note reason">{shown.error}</p>
    {/if}
    {#if every}
      <section class="part" aria-label={machineName}>
        <h2 class="shelf">{machineName}</h2>
        {@render cards(read.accounts, machineName)}
      </section>
      {#each linked as other (other.name)}
        {@render machine(other)}
      {/each}
      {#if linked.length === 0}
        <p class="note">No other machine is linked to {machineName}.</p>
      {/if}
    {:else}
      {@render cards(read.accounts, machineName)}
    {/if}
    <p class="note foot">
      <ToneDot tone="quiet" /><span class="spoken">The green dot</span>
      is the account agents start with.{#if rows.length > 0}
        Asked to {asked(rows)} on {where}, once per account; it costs no tokens.{/if}
    </p>
  {/if}
</section>

<style>
  .screen {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: var(--gap) var(--gutter) 40px;
  }

  .busy {
    display: flex;
    padding-right: var(--inset);
  }

  .cards,
  .part {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .shelf {
    display: flex;
    align-items: baseline;
    gap: var(--gap);
    margin: 0;
    color: var(--text);
    font-size: 15px;
    font-weight: 600;
  }

  .beside {
    color: var(--muted);
    font-size: 13px;
    font-weight: 400;
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .reason {
    color: var(--failed);
    overflow-wrap: anywhere;
  }

  .failed {
    display: flex;
    align-items: center;
    gap: var(--gap);
  }

  .failed .reason {
    flex: 1;
    min-width: 0;
  }

  .foot {
    display: block;
    margin-top: auto;
    font-size: 14px;
  }

  .foot > :global(.dot) {
    display: inline-block;
    margin-right: 2px;
  }
</style>
