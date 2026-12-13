<script lang="ts">
  import type { AgentRow_Serialize as AgentRow } from '../../lib/bindings'
  import { label, place, statusName, where } from '../../lib/board'
  import type { Progress } from '../../lib/closeAgent.svelte'
  import { contextChip } from '../../lib/contextUse'
  import { workspaceEntry } from '../../lib/pullRequest'
  import type { WorkspaceTab } from '../../lib/router.svelte'
  import { compactHeader } from '../../lib/thread'
  import Button from '../../lib/ui/Button.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import ContextChip from './ContextChip.svelte'
  import PullChip from './PullChip.svelte'
  import StatusDot from '../../lib/ui/StatusDot.svelte'
  import ToolButton from '../../lib/ui/ToolButton.svelte'

  let {
    row,
    backTo,
    agents,
    below = 0,
    topmost = false,
    rooted = false,
    boxed = false,
    sendable,
    closable,
    progress,
    onback,
    onterminal,
    onworkspace,
    onstart,
    onclose,
    oncontext,
    bar = $bindable(null),
  }: {
    row: AgentRow
    backTo: string | null
    agents: AgentRow[]
    below?: number
    topmost?: boolean
    rooted?: boolean
    boxed?: boolean
    sendable: boolean
    closable: boolean
    progress: Progress
    onback: () => void
    onterminal: (row: AgentRow) => void
    onworkspace: (workspace: number, title: string, boot: string, tab?: WorkspaceTab) => void
    onstart: (workspace: number) => void
    onclose: (from: HTMLElement | null) => void
    oncontext: (from: HTMLElement) => void
    bar?: HTMLElement | null
  } = $props()

  let scrolled = $state(0)
  let tall = $state(0)
  let closing = $state<HTMLElement | null>(null)

  const compact = $derived(boxed || compactHeader(scrolled, tall))
  const context = $derived(contextChip(row))
  const entry = $derived(workspaceEntry(row.pull_request))

  $effect(() => {
    const seen = () => (scrolled = window.scrollY)
    seen()
    window.addEventListener('scroll', seen, { passive: true })
    return () => window.removeEventListener('scroll', seen)
  })
</script>

<NavBar bind:bar {backTo} {onback} {below} {topmost} {rooted} measure="column" edge={compact}>
  {#snippet center()}
    <div class="short" class:compact aria-hidden="true">
      <StatusDot status={row.status} />
      <span class="called">{label(row, agents)}</span>
    </div>
  {/snippet}
  {#snippet right()}
    <ToolButton label="Terminal" icon="square-terminal" onclick={() => onterminal(row)} />
    <ToolButton
      label={entry.label}
      icon="folder"
      dot={entry.dot}
      onclick={() => onworkspace(row.workspace, where(row), row.boot, entry.tab)}
    />
    <ToolButton label="New agent" icon="plus" disabled={!sendable} onclick={() => onstart(row.workspace)} />
  {/snippet}
</NavBar>
<header class="head" class:spoken={boxed} bind:clientHeight={tall}>
  <StatusDot status={row.status} size={20} />
  <div class="lines">
    <h1 class="title">{label(row, agents)}</h1>
    <p class="place"><span class="status">{statusName(row.status)}</span> · {place(row)} › {row.tab_name}</p>
  </div>
</header>
{#if row.pull_request !== null || context !== null}
  <div class="chips" class:spoken={boxed}>
    {#if row.pull_request !== null}
      <PullChip pull={row.pull_request} onopen={() => onworkspace(row.workspace, where(row), row.boot, 'pr')} />
    {/if}
    {#if context !== null}
      <ContextChip chip={context} onopen={oncontext} />
    {/if}
  </div>
{/if}
<div class="close" class:spoken={boxed} bind:this={closing}>
  {#if progress === 'closing'}
    <Button tone="plain" quiet resting>Closing…</Button>
  {:else}
    <Button tone="plain" quiet resting={!closable && progress === null} busy={progress === 'checking'} onclick={() => onclose(closing)}>
      Close agent
    </Button>
  {/if}
</div>

<style>
  .short {
    display: inline-flex;
    align-items: center;
    max-width: 0;
    overflow: hidden;
    vertical-align: middle;
    gap: 6px;
    min-width: 0;
    min-height: 44px;
    visibility: hidden;
    opacity: 0;
    transition:
      opacity 150ms ease-out,
      visibility 150ms,
      max-width 0s 150ms;
  }

  .short.compact {
    max-width: 100%;
    visibility: visible;
    opacity: 1;
    transition-delay: 0s;
  }

  .called {
    overflow: hidden;
    color: var(--text);
    font-size: 15px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--inset);
  }

  .lines {
    min-width: 0;
  }

  .title {
    margin: 0;
    overflow: hidden;
    color: var(--text);
    font-size: 20px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place {
    margin: 0;
    overflow: hidden;
    color: var(--muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .status {
    color: var(--soft);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap);
    padding-left: calc(20px + var(--inset));
  }

  .close {
    display: flex;
  }

  @media (prefers-reduced-motion: reduce) {
    .short {
      transition: none;
    }
  }
</style>
