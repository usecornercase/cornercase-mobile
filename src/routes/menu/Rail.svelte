<script lang="ts">
  import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize } from '../../lib/bindings'
  import { heading, status } from '../../lib/connection'
  import { ENTRIES, machineLabel, needing, needingText, newsText, todoText, type EntryId } from '../../lib/menu'
  import { failedText } from '../../lib/scheduled'
  import { retryClock } from '../../lib/retryClock.svelte'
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
  class="machine"
  type="button"
  aria-haspopup="dialog"
  aria-label={machineLabel(title, demo, shown.text)}
  onclick={(event) => onmachines(event.currentTarget)}
  ontouchstart={() => {}}
>
  <span class="box"><ToneDot tone={shown.tone} pulsing={shown.pulsing} /></span>
</button>
<span class="rule" aria-hidden="true"></span>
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
          <span class="spoken">{entry.label}</span>
          {#if entry.id === 'agents' && count > 0}
            <span class="badge" aria-hidden="true">{count}</span>
            <span class="spoken">, {needingText(count)}</span>
          {/if}
          {#if entry.id === 'scheduled' && failed > 0}
            <span class="badge failed" aria-hidden="true">{failed}</span>
            <span class="spoken">, {failedText(failed)}</span>
          {/if}
          {#if entry.id === 'bots' && unread > 0}
            <span class="spoken">, {newsText(unread)}</span>
          {/if}
          {#if entry.id === 'todo' && todos > 0}
            <span class="spoken">, {todoText(todos)}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
</nav>

<style>
  .machine {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    padding: 0;
    border: 0;
    background: none;
  }

  .box {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--edge);
    border-radius: var(--radius-control);
    background: var(--raised);
  }

  .machine:active .box {
    background: linear-gradient(var(--hover), var(--hover)), var(--raised);
  }

  :global(html.pointing) .machine:hover .box {
    background: linear-gradient(var(--hover), var(--hover)), var(--raised);
  }

  .rule {
    flex: none;
    width: 32px;
    height: 1px;
    margin: 10px 0;
    background: var(--border);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .entry {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-card);
    background: none;
    color: var(--soft);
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

  .badge {
    position: absolute;
    top: 4px;
    right: 4px;
    box-sizing: border-box;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--waiting);
    box-shadow: 0 0 0 2px var(--menu);
    color: var(--glass);
    font-size: 11px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
  }

  .badge.failed {
    background: var(--failed);
  }
</style>
