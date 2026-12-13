<script lang="ts">
  import { CLOSED, type ChangesState } from '../../lib/changes.svelte'
  import type { FilesState } from '../../lib/files.svelte'
  import type { WorkspaceTab } from '../../lib/router.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import Changes from '../changes/Changes.svelte'
  import Files from '../files/Files.svelte'

  const TABS: [WorkspaceTab, string][] = [
    ['changes', 'Changes'],
    ['files', 'Files'],
  ]

  let {
    title,
    tab,
    changes,
    files,
    backTo,
    onback,
    ontab,
    onchange,
    onfile,
  }: {
    title: string
    tab: WorkspaceTab
    changes: ChangesState
    files: FilesState
    backTo: string | null
    onback: () => void
    ontab: (tab: WorkspaceTab) => void
    onchange: (path: string) => void
    onfile: (path: string) => void
  } = $props()

  const listed = $derived(changes.listed)
  const changed = $derived(listed?.files.length ?? 0)
  const gone = $derived(changes.gone || files.gone)
</script>

<section class="screen">
  <NavBar {backTo} {title} {onback} topmost measure="column">
    {#snippet right()}
      {#if tab === 'changes' && listed !== null}
        <p class="totals"><span class="plus">+{listed.added}</span> <span class="minus">−{listed.removed}</span></p>
      {/if}
    {/snippet}
  </NavBar>
  {#if gone}
    <p class="note">{CLOSED}.</p>
  {:else}
    <Segmented label="What to show" options={TABS} counts={{ changes: changed }} bind:value={() => tab, ontab} />
    {#if tab === 'changes'}
      <Changes {changes} onopen={onchange} />
    {:else}
      <Files {files} onopen={onfile} />
    {/if}
  {/if}
</section>

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--inset-wide);
    padding: var(--gap) var(--gutter) 40px;
  }

  .totals {
    margin: 0;
    padding-right: var(--inset);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .plus {
    color: var(--done);
  }

  .minus {
    color: var(--failed);
  }

  .note {
    margin: 0;
    color: var(--muted);
  }
</style>
