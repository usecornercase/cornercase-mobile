<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import { CANCEL_PX, timeOf, type Voice } from '../../lib/voice.svelte'

  let { voice, room }: { voice: Voice; room: number } = $props()
</script>

<div class="voice" style:right="{room}px">
  {#if voice.phase === 'transcribing'}
    <Spinner />
    <span>Transcribing…</span>
  {:else}
    <span class="dot"></span>
    <span class="time">{timeOf(voice.seconds)}</span>
    {#if voice.handsFree}
      <button
        class="throw"
        type="button"
        onmousedown={(event) => event.preventDefault()}
        onclick={() => voice.drop()}
        ontouchstart={() => {}}
      >
        Cancel
      </button>
    {:else}
      <span class="cancel" style:transform="translateX({-voice.slid / 2}px)" style:opacity={1 - voice.slid / CANCEL_PX}>
        <Icon name="chevron-left" size={16} />Slide to cancel
      </span>
    {/if}
  {/if}
</div>

<style>
  .voice {
    position: absolute;
    bottom: 0;
    left: 0;
    display: flex;
    align-items: center;
    gap: var(--gap);
    height: 44px;
    padding: 0 var(--inset-wide);
    border-radius: var(--radius-sheet);
    background: linear-gradient(var(--field), var(--field)), var(--glass);
    color: var(--soft);
    pointer-events: none;
  }

  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--failed);
    animation: blink 1.2s ease-in-out infinite alternate;
  }

  .time {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .cancel {
    display: flex;
    align-items: center;
    margin: 0 auto;
    color: var(--muted);
    white-space: nowrap;
  }

  .throw {
    min-width: 44px;
    height: 44px;
    margin: 0 auto;
    padding: 0 var(--inset-wide);
    border: 0;
    border-radius: var(--radius-sheet);
    background: none;
    color: var(--text);
    font: inherit;
    font-weight: 600;
    pointer-events: auto;
  }

  .throw:active {
    background: var(--hover);
  }

  :global(html.pointing) .throw:hover {
    background: var(--hover);
  }

  @keyframes blink {
    to {
      opacity: 0.35;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dot {
      animation: none;
    }
  }
</style>
