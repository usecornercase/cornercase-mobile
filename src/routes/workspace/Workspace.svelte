<script lang="ts">
  import { CLOSED, type ChangesState } from '../../lib/changes.svelte'
  import type { FilesState } from '../../lib/files.svelte'
  import { PULL, turned } from '../../lib/pullRefresh'
  import type { PullRequestState } from '../../lib/pullRequest.svelte'
  import type { WorkspaceTab } from '../../lib/router.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import ToolButton from '../../lib/ui/ToolButton.svelte'
  import Changes from '../changes/Changes.svelte'
  import Files from '../files/Files.svelte'
  import PullRequest from '../pull/PullRequest.svelte'

  const TABS: [WorkspaceTab, string][] = [
    ['changes', 'Changes'],
    ['files', 'Files'],
    ['pr', 'PR'],
  ]

  let {
    title,
    tab,
    changes,
    files,
    pull,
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
    pull: PullRequestState
    backTo: string | null
    onback: () => void
    ontab: (tab: WorkspaceTab) => void
    onchange: (path: string) => void
    onfile: (path: string) => void
  } = $props()

  const listed = $derived(changes.listed)
  const changed = $derived(listed?.files.length ?? 0)
  const gone = $derived(changes.gone || files.gone || pull.gone)

  let screen = $state<HTMLElement | null>(null)
  let pulled = $state(0)
</script>

<section class="screen" bind:this={screen}>
  <NavBar {backTo} {title} {onback} topmost measure="column">
    {#snippet right()}
      {#if tab === 'changes' && listed !== null}
        <p class="totals"><span class="plus">+{listed.added}</span> <span class="minus">−{listed.removed}</span></p>
      {:else if tab === 'pr' && !gone}
        <ToolButton
          label="Ask again"
          icon="rotate-ccw"
          size={22}
          turn={turned(pulled)}
          armed={pulled >= PULL}
          busy={pull.loading}
          disabled={pull.loading}
          onclick={() => void pull.refresh()}
        />
      {/if}
    {/snippet}
  </NavBar>
  {#if gone}
    <p class="note">{CLOSED}.</p>
  {:else}
    <Segmented label="What to show" options={TABS} counts={{ changes: changed }} bind:value={() => tab, ontab} />
    {#if tab === 'changes'}
      <Changes {changes} onopen={onchange} />
    {:else if tab === 'files'}
      <Files {files} onopen={onfile} />
    {:else}
      <PullRequest {pull} area={screen} onpull={(px) => (pulled = px)} />
    {/if}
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
