<script lang="ts">
  import { untrack } from 'svelte'
  import type { AgentRow_Serialize as AgentRow } from '../../lib/bindings'
  import { RANGES, blocks, target, written } from '../../lib/recap'
  import type { RecapState } from '../../lib/recap.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import RecapText from './RecapText.svelte'

  const TICK_MS = 30_000

  let {
    recap,
    agents,
    machineName,
    connected,
    below = 0,
    onagent,
    onpull,
    now: given,
  }: {
    recap: RecapState
    agents: AgentRow[] | null
    machineName: string
    connected: boolean
    below?: number
    onagent: (pane: number) => void
    onpull: (workspace: number, title: string, boot: string) => void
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
    const wanted = recap.range
    if (connected) {
      untrack(() => void recap.load(wanted))
    }
  })

  const now = $derived(given ?? clock)
  const shown = $derived(recap.of(recap.range))
  const read = $derived(shown.recap)
  const text = $derived(read?.text ?? null)
  const rows = $derived(agents ?? [])
  const lines = $derived(read === null || text === null ? [] : blocks(text, read.places))
  const tappable = $derived(
    lines.some((block) => block.pieces.some((piece) => piece.kind === 'place' && target(piece.place, rows) !== null)),
  )
  const labelled = $derived(recap.range === 'yesterday' && text !== null ? (read?.label ?? null) : null)

  const again = () => void recap.ask(recap.range, true)
  const retry = () => void recap.ask(recap.range, false)
  const writing = $derived(shown.reading && read !== null)
  const getting = $derived(shown.reading && read === null)
</script>

<section class="screen" style:--below="{below}px">
  <div class="heading">
    <h1 class="title">Recap</h1>
    <Button tone="link" busy={writing} resting={!connected || getting} onclick={again}>
      {#if !writing}<Icon name="rotate-cw" size={18} />{/if}
      Write again
    </Button>
  </div>
  <Segmented label="Which recap" options={RANGES} bind:value={recap.range} />
  <div class="body">
    {#if read === null}
      {#if getting}
        <p class="note"><Spinner />Getting the recap…</p>
        <p class="note">{machineName} writes a new one when the last is old, which can take a minute.</p>
      {:else if shown.error !== null && connected}
        <div class="failed">
          <p class="note reason">{shown.error}</p>
          <Button tone="plain" onclick={retry}>Try again</Button>
        </div>
      {/if}
    {:else}
      {#if shown.error !== null}
        <p class="note reason">{shown.error}</p>
      {/if}
      {#if text === null && read.error !== null}
        <p class="note reason">No recap yet: {read.error}</p>
        <p class="note">
          An agent on {machineName} writes the recap. Choose it in cornercase › Settings › Agents › Recap on that computer.
        </p>
        <div class="retry">
          <Button tone="plain" busy={writing} resting={!connected} onclick={retry}>Try again</Button>
        </div>
      {:else if text === null && read.empty !== null}
        <p class="note">{read.empty}</p>
      {:else if text !== null}
        {#if read.error !== null}
          <p class="note reason">Could not write it again: {read.error}</p>
        {/if}
        {#if labelled !== null}
          <p class="note">{labelled}</p>
        {/if}
        <RecapText blocks={lines} agents={rows} {onagent} {onpull} />
      {/if}
    {/if}
  </div>
  {#if read !== null && text !== null}
    <p class="foot">{written(read, now, tappable)}</p>
  {/if}
</section>

<style>
  .screen {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: calc(var(--below) + var(--inset)) var(--gutter) 40px;
  }

  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap);
    margin-bottom: var(--inset);
    font-size: 16px;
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

  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 24px 0;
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

  .retry {
    display: flex;
  }

  .foot {
    margin: auto calc(-1 * var(--gutter)) 0;
    padding: 16px var(--gutter) 0;
    border-top: 1px solid var(--border);
    color: var(--muted);
    font-size: 14px;
  }
</style>
