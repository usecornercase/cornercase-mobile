<script lang="ts">
  import { runFacts } from '../../lib/scheduled'
  import type { RunState } from '../../lib/scheduledRun.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Markdown from '../../lib/ui/Markdown.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'

  const NO_RESULT = 'No result was kept for this run.'

  let {
    run,
    title,
    backTo,
    onback,
    now = Date.now(),
  }: {
    run: RunState
    title: string
    backTo: string | null
    onback: () => void
    now?: number
  } = $props()

  const shown = $derived(run.shown)
  const read = $derived(shown.run)
  const result = $derived(read?.result ?? null)
</script>

<section class="screen">
  <NavBar {backTo} {title} {onback} topmost measure="column" />
  {#if read === null}
    {#if shown.error !== null}
      <div class="failed">
        <p class="note reason">{shown.error}</p>
        <Button tone="plain" onclick={() => void run.retry()}>Try again</Button>
      </div>
    {:else}
      <p class="note"><Spinner />Reading the run…</p>
    {/if}
  {:else}
    {#each runFacts(read, now) as fact (fact)}
      <p class="note">{fact}</p>
    {/each}
    {#if result !== null}
      <Markdown text={result.text} />
      {#if result.cut}
        <p class="note">The message was cut.</p>
      {/if}
    {:else}
      <p class="note">{read.note ?? NO_RESULT}</p>
    {/if}
  {/if}
</section>

<style>
  .screen {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    padding: var(--gap) var(--gutter) 40px;
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .reason {
    flex: 1;
    min-width: 0;
    color: var(--failed);
  }

  .failed {
    display: flex;
    align-items: center;
    gap: var(--gap);
  }
</style>
