<script lang="ts">
  import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
  import {
    failedLine,
    nextText,
    routineLine,
    routineText,
    runs,
    sections,
    startedLine,
    startedState,
    subject,
    type Entry,
  } from '../../lib/scheduled'
  import type { Scheduling } from '../../lib/scheduled.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Mark from '../../lib/ui/Mark.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import StatusDot from '../../lib/ui/StatusDot.svelte'
  import EntryRow from './EntryRow.svelte'
  import RoutineSheet from './RoutineSheet.svelte'

  const TICK_MS = 30_000

  let {
    entries,
    agents,
    connection,
    scheduling,
    below = 0,
    now: given,
    onopen,
    onrun,
  }: {
    entries: Entry[] | null
    agents: AgentRow[] | null
    connection: ConnectionView_Serialize
    scheduling: Scheduling | null
    below?: number
    now?: number
    onopen: (pane: number) => void
    onrun: (entry: Entry) => void
  } = $props()

  let clock = $state(Date.now())
  let asking = $state<{ id: number; anchor: HTMLElement } | null>(null)

  $effect(() => {
    if (given === undefined) {
      const timer = setInterval(() => (clock = Date.now()), TICK_MS)
      return () => clearInterval(timer)
    }
  })

  const now = $derived(given ?? clock)
  const listed = $derived(entries ?? [])
  const shown = $derived(sections(listed, now))
  const resting = $derived(connection.state !== 'connected')
  const empty = $derived(Object.values(shown).every((rows) => rows.length === 0))
  const routine = $derived(asking === null ? null : (shown.routines.find((entry) => entry.id === asking?.id) ?? null))

  const busy = (entry: Entry) => scheduling?.busy(entry.id) ?? false

  const emblemOf = (entry: Entry) => (entry.waits ? 'server' : entry.routine !== null ? 'repeat' : 'clock')

  const chipOf = (entry: Entry) => (entry.flow === null ? null : 'flow')

  const open = (entry: Entry) => (entry.pane === null ? onrun(entry) : onopen(entry.pane))

  const runNow = (entry: Entry) => void scheduling?.run(entry, listed)

  const toggle = (chosen: Entry) => {
    asking = null
    void scheduling?.pause(chosen)
  }
</script>

{#snippet lines(texts: string[])}
  {#each texts as text (text)}<span>{text}</span>{/each}
{/snippet}

<section class="scheduled" style:--below="{below}px">
  <h1 class="heading">Scheduled</h1>
  {#if entries === null}
    <div class="waiting">
      <Mark unit={5} pulsing={connection.state === 'connecting'} />
    </div>
  {:else if empty}
    <p class="empty">Nothing scheduled.</p>
  {:else}
    {#if shown.failed.length > 0}
      <h2 class="section failed">Failed</h2>
      <ul class="rows">
        {#each shown.failed as entry (entry.id)}
          <li>
            <EntryRow title={entry.label} sub={failedLine(entry, now)} emblem={emblemOf(entry)} failed>
              {#snippet right()}
                {#if runs(entry, listed) !== null}
                  <Button tone="plain" compact busy={busy(entry)} {resting} onclick={() => runNow(entry)}>Run now</Button>
                {/if}
              {/snippet}
            </EntryRow>
          </li>
        {/each}
      </ul>
    {/if}
    {#if shown.next.length > 0}
      <h2 class="section">Next</h2>
      <ul class="rows">
        {#each shown.next as entry (entry.id)}
          <li>
            <EntryRow title={entry.label} sub={subject(entry)} chip={chipOf(entry)} emblem={emblemOf(entry)}>
              {#snippet right()}{@render lines(nextText(entry, now))}{/snippet}
            </EntryRow>
          </li>
        {/each}
      </ul>
    {/if}
    {#if shown.routines.length > 0}
      <h2 class="section">Routines</h2>
      <ul class="rows">
        {#each shown.routines as entry (entry.id)}
          <li>
            <EntryRow
              title={entry.label}
              sub={routineLine(entry)}
              emblem="repeat"
              busy={busy(entry)}
              popup
              onclick={(anchor) => (asking = { id: entry.id, anchor })}
            >
              {#snippet right()}
                {#if busy(entry)}<Spinner />{:else}{@render lines(routineText(entry, now))}{/if}
              {/snippet}
            </EntryRow>
          </li>
        {/each}
      </ul>
    {/if}
    {#if shown.started.length > 0}
      <h2 class="section">Started today</h2>
      <ul class="rows">
        {#each shown.started as entry (entry.id)}
          <li>
            <EntryRow title={entry.label} sub={startedLine(entry, agents ?? [], now)} onclick={() => open(entry)}>
              {#snippet mark()}<StatusDot status={startedState(entry, agents ?? []).status} />{/snippet}
              {#snippet right()}<span class="open">Open</span>{/snippet}
            </EntryRow>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if routine !== null && asking !== null}
    <RoutineSheet
      {routine}
      {now}
      {resting}
      anchor={asking.anchor}
      oncancel={() => (asking = null)}
      onconfirm={() => toggle(routine)}
    />
  {/if}
</section>

<style>
  .scheduled {
    padding: calc(var(--below) + var(--inset)) var(--gutter) var(--inset-wide);
  }

  .heading {
    margin: 0 0 var(--inset);
    color: var(--text);
    font-size: 20px;
    font-weight: 600;
  }

  .waiting {
    display: flex;
    justify-content: center;
    padding-top: 28px;
  }

  .empty {
    margin: 40px 0 0;
    color: var(--muted);
    text-align: center;
  }

  .rows {
    margin: 0 calc(-1 * var(--inset));
    padding: 0;
    list-style: none;
  }

  .section {
    margin: calc(2 * var(--inset)) 0 var(--gap);
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
  }

  .heading + .section {
    margin-top: 0;
  }

  .section.failed {
    color: var(--failed);
  }

  .open {
    color: var(--accent);
    font-size: 17px;
  }
</style>
