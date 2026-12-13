<script lang="ts">
  import type { Mode } from '../../lib/bindings'
  import type { ChangesState } from '../../lib/changes.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import FileRow from './FileRow.svelte'

  const MODES: [Mode, string][] = [
    ['uncommitted', 'Uncommitted'],
    ['commits', 'Commits'],
    ['all', 'All'],
  ]

  let {
    changes,
    onopen,
  }: {
    changes: ChangesState
    onopen: (path: string) => void
  } = $props()

  const summary = $derived(changes.summary)
  const listed = $derived(changes.listed)
  const files = $derived(changes.files)

  const empty = (mode: Mode, base: string | null) => {
    if (mode === 'uncommitted') {
      return 'No uncommitted changes'
    }
    if (base === null) {
      return 'No changes'
    }
    return mode === 'commits' ? `No commits ahead of ${base}` : `Nothing changed since ${base}`
  }

  const viewed = (path: string, seen: boolean) => void changes.mark(path, seen)
</script>

<div class="modes" role="group" aria-label="Mode">
  {#each MODES as [mode, name] (mode)}
    <button
      class="mode"
      type="button"
      aria-pressed={changes.mode === mode}
      onclick={() => void changes.show(mode)}
      ontouchstart={() => {}}
    >
      {name}
    </button>
  {/each}
</div>
{#if summary?.state === 'failed'}
  <p class="note">{summary.error ?? 'Could not read the changes.'}</p>
{:else if files.length > 0}
  <ul class="files">
    {#each files as file (file.path)}
      <li><FileRow {file} {onopen} onviewed={viewed} /></li>
    {/each}
  </ul>
{:else if summary === null || summary.state === 'loading'}
  <p class="note"><Spinner />Reading the changes…</p>
{:else}
  <p class="note">{empty(changes.mode, listed?.base ?? null)}</p>
{/if}

<style>
  .modes {
    display: flex;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--field);
  }

  .mode {
    flex: 1;
    min-height: 44px;
    padding: 0 var(--gap);
    border: 0;
    border-radius: calc(var(--radius-control) - 2px);
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 15px;
  }

  .mode:active {
    background: var(--hover);
  }

  :global(html.pointing) .mode:not([aria-pressed='true']):hover {
    background: var(--hover);
  }

  .mode[aria-pressed='true'] {
    background: var(--selected);
    color: var(--text);
  }

  .files {
    margin: 0 calc(-1 * var(--inset));
    padding: 0;
    list-style: none;
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
  }
</style>
