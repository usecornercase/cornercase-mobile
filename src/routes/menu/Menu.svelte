<script lang="ts">
  import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
  import { heading, status } from '../../lib/connection'
  import { ENTRIES, needing, needingText, newsText, todoText, type EntryId } from '../../lib/menu'
  import { failedText } from '../../lib/scheduled'
  import { retryClock } from '../../lib/retryClock.svelte'
  import DemoTag from '../../lib/ui/DemoTag.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import ToneDot from '../../lib/ui/ToneDot.svelte'

  let {
    machineName,
    demo,
    connection,
    agents,
    todos,
    unread = 0,
    current,
    failed = 0,
    onmachines,
    onentry,
  }: {
    machineName: string
    demo: boolean
    connection: ConnectionView_Serialize
    agents: AgentRow[] | null
    todos: number
    unread?: number
    current: EntryId
    failed?: number
    onmachines: (from: HTMLElement) => void
    onentry: (id: EntryId) => void
  } = $props()

  const clock = retryClock(() => connection)

  const shown = $derived(status(connection, clock.elapsed))
  const title = $derived(heading(connection, machineName).title)
  const count = $derived(needing(agents))
</script>

<button
  class="card"
  type="button"
  aria-haspopup="dialog"
  onclick={(event) => onmachines(event.currentTarget)}
  ontouchstart={() => {}}
>
  <ToneDot tone={shown.tone} pulsing={shown.pulsing} />
  <span class="lines">
    <span class="title">
      <span class="name">{title}</span>
      {#if demo}
        <DemoTag />
      {/if}
    </span>
    <span class="state">{shown.text}</span>
  </span>
  <span class="switch"><Icon name="chevrons-up-down" size={20} /></span>
</button>
<nav class="entries" aria-label="Menu">
  <ul class="list">
    {#each ENTRIES as entry (entry.id)}
      <li>
        <button
          class="entry"
          class:current={entry.id === current}
          type="button"
          aria-current={entry.id === current ? 'page' : undefined}
          onclick={() => onentry(entry.id)}
          ontouchstart={() => {}}
        >
          <Icon name={entry.icon} size={24} />
          <span class="label">{entry.label}</span>
          {#if entry.id === 'agents' && count > 0}
            <span class="badge" aria-hidden="true">{count}</span>
            <span class="spoken">, {needingText(count)}</span>
          {/if}
          {#if entry.id === 'bots' && unread > 0}
            <span class="note" aria-hidden="true">{unread} new</span>
            <span class="spoken">, {newsText(unread)}</span>
          {/if}
          {#if entry.id === 'scheduled' && failed > 0}
            <span class="note failed">{failedText(failed)}</span>
          {/if}
          {#if entry.id === 'todo' && todos > 0}
            <span class="count" aria-hidden="true">{todos}</span>
            <span class="spoken">, {todoText(todos)}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .card {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--inset);
    width: 100%;
    min-height: 64px;
    padding: var(--inset);
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--raised);
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  .card:active {
    background: linear-gradient(var(--hover), var(--hover)), var(--raised);
  }

  :global(html.pointing) .card:hover {
    background: linear-gradient(var(--hover), var(--hover)), var(--raised);
  }

  .lines {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-width: 0;
  }

  .name,
  .state {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .name {
    font-size: 17px;
    font-weight: 600;
  }

  .state {
    color: var(--muted);
    font-size: 14px;
  }

  .switch {
    display: flex;
    flex: none;
    color: var(--soft);
  }

  .entries {
    margin-top: var(--inset-wide);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .entry {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--inset);
    width: 100%;
    min-height: 48px;
    padding: 0 var(--inset);
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--soft);
    font: inherit;
    font-size: 17px;
    text-align: left;
  }

  .entry:active {
    background: var(--hover);
  }

  :global(html.pointing) .entry:not(.current):hover {
    background: var(--hover);
  }

  .entry.current {
    background: var(--selected);
    color: var(--text);
  }

  .label {
    flex: 1;
  }

  .note {
    flex: none;
    color: var(--muted);
    font-size: 15px;
  }

  .note.failed {
    color: var(--failed);
  }

  .count {
    color: var(--muted);
    font-size: 15px;
  }

  .badge {
    box-sizing: border-box;
    min-width: 22px;
    height: 22px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--waiting);
    color: var(--glass);
    font-size: 13px;
    font-weight: 700;
    line-height: 22px;
    text-align: center;
  }
</style>
