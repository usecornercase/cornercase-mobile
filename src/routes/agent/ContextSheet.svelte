<script lang="ts">
  import {
    categoryRows,
    fileName,
    filled,
    footnote,
    headline,
    notLoaded,
    serverLine,
    tokens,
    total,
  } from '../../lib/contextUse'
  import type { ContextState } from '../../lib/contextUse.svelte'
  import { near } from '../../lib/usage'
  import Button from '../../lib/ui/Button.svelte'
  import Meter from '../../lib/ui/Meter.svelte'
  import Sheet from '../../lib/ui/Sheet.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'

  let {
    context,
    now,
    anchor = null,
    oncancel,
    onagain,
  }: {
    context: ContextState
    now: number
    anchor?: HTMLElement | null
    oncancel: () => void
    onagain: () => void
  } = $props()

  const use = $derived(context.use)
  const percent = $derived(use === null ? null : filled(use))
  const breakdown = $derived(use?.breakdown ?? null)
  const failure = $derived(context.failed ?? use?.error ?? null)
  const note = $derived(footnote(context.readAt, context.loading, now))
</script>

<Sheet label="Context" {anchor} {oncancel}>
  <h2 class="title">Context</h2>
  {#if use !== null}
    {@const sum = total(use)}
    <p class="line">{headline(use)}</p>
    {#if sum !== null}
      <p class="line">{sum}</p>
    {/if}
    {#if percent !== null}
      <Meter {percent} tone={near(percent) ? 'waiting' : 'accent'} />
    {/if}
  {/if}
  {#if breakdown !== null}
    {@const unloaded = notLoaded(breakdown)}
    <div class="parts">
      {#each categoryRows(breakdown) as part, at (at)}
        <p class="row" class:quiet={part.quiet}>
          <span class="name">{part.name}</span><span class="count">{part.tokens}</span><span class="count share">{part.share}</span>
        </p>
      {/each}
      {#if unloaded !== null}
        <p class="small">{unloaded}</p>
      {/if}
      {#if breakdown.memory_files.length > 0}
        <h3 class="heading">Memory files</h3>
        {#each breakdown.memory_files as file, at (at)}
          <p class="row"><span class="name">{fileName(file.path)}</span><span class="count">{tokens(file.tokens)}</span><span class="count share"></span></p>
        {/each}
      {/if}
      {#if breakdown.mcp_servers.length > 0}
        <h3 class="heading">MCP servers</h3>
        {#each breakdown.mcp_servers as server, at (at)}
          <p class="row"><span class="name">{serverLine(server)}</span><span class="count">{tokens(server.tokens)}</span><span class="count share"></span></p>
        {/each}
      {/if}
      {#if breakdown.conversation === null}
        <p class="small">No conversation yet: this is what a new one starts with.</p>
      {/if}
    </div>
  {/if}
  {#if use?.notice}
    <p class="small">{use.notice}</p>
  {/if}
  {#if failure !== null}
    <p class="failed" role="alert">Context unavailable: {failure}</p>
  {/if}
  <p class="small note" aria-live="polite">
    {#if context.loading}<Spinner />{/if}{note}
  </p>
  <div class="actions">
    <Button tone="plain" resting={context.loading} onclick={onagain}>Ask again</Button>
    <Button tone="primary" onclick={oncancel}>Done</Button>
  </div>
</Sheet>

<style>
  .title {
    margin: 0;
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
  }

  .line {
    margin: 0;
    color: var(--soft);
    font-size: 15px;
    line-height: 20px;
  }

  .parts {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 50vh;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .row {
    display: flex;
    gap: var(--gap);
    margin: 0;
    color: var(--soft);
    font-size: 14px;
  }

  .row.quiet {
    color: var(--muted);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .share {
    flex: none;
    min-width: 6ch;
  }

  .heading {
    margin: var(--gap) 0 0;
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
  }

  .small {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .failed {
    margin: 0;
    color: var(--failed);
    font-size: 14px;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin-top: var(--inset);
  }
</style>
