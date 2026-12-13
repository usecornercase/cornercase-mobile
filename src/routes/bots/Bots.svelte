<script lang="ts">
  import type { BotsState } from '../../lib/bots.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import BotRow from './BotRow.svelte'

  const TICK_MS = 15_000

  let {
    bots,
    connected,
    below = 0,
    onopen,
  }: {
    bots: BotsState
    connected: boolean
    below?: number
    onopen: (bot: string) => void
  } = $props()

  const listed = $derived(bots.bots)

  let now = $state(Date.now())

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS)
    return () => clearInterval(timer)
  })
</script>

<section class="screen" style:--below="{below}px">
  <h1 class="title">Bots</h1>
  {#if listed === null}
    {#if connected}
      <p class="note"><Spinner />Getting the bots…</p>
    {:else}
      <p class="note">Not connected to the machine. Its bots show once it connects.</p>
    {/if}
  {:else if listed.length === 0}
    <p class="note">No bots on this machine yet. Make one there with cornercase bot new.</p>
  {:else}
    <ul class="list">
      {#each listed as bot (bot.id)}
        <BotRow {bot} {now} onopen={() => onopen(bot.id)} />
      {/each}
    </ul>
  {/if}
  <p class="foot">
    Bots live outside the projects, each with its own chat and memory. Opening one shows the same chat as the agents'.
  </p>
</section>

<style>
  .screen {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    min-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: calc(var(--below) + var(--inset)) var(--gutter) 40px;
  }

  .title {
    margin: 0 0 var(--inset);
    overflow: hidden;
    color: var(--text);
    font-size: 20px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 0 10px;
    color: var(--muted);
    font-size: 13px;
  }

  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .foot {
    margin: auto 0 0;
    padding-top: 16px;
    color: var(--muted);
    font-size: 14px;
  }
</style>
