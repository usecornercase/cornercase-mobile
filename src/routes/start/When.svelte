<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import type { Kind } from '../../lib/startLater'
  import type { StartLater } from '../../lib/startLater.svelte'
  import Field from '../../lib/ui/Field.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import Switch from './Switch.svelte'

  type Timing = 'now' | 'later'

  const TICK_MS = 30_000

  const TIMINGS: [Timing, string][] = [
    ['now', 'Now'],
    ['later', 'Later'],
  ]

  let {
    later,
    kind,
    usage = [],
    disabled,
    now: given,
  }: {
    later: StartLater
    kind: Kind
    usage?: AccountUsage[]
    disabled: boolean
    now?: number
  } = $props()

  const id = $props.id()

  let clock = $state(Date.now())

  $effect(() => {
    if (given === undefined) {
      const timer = setInterval(() => (clock = Date.now()), TICK_MS)
      return () => clearInterval(timer)
    }
  })

  const now = $derived(given ?? clock)
  const chips = $derived(later.chips(kind, now))
  const chosen = $derived(later.chosen(kind, now))
  const repeats = $derived(later.repeats(kind))
</script>

<section class="when">
  <div class="timing">
    <p class="label">When</p>
    <Segmented
      label="When"
      options={TIMINGS}
      bind:value={() => (later.on ? 'later' : 'now'), (timing) => (later.on = timing === 'later')}
      {disabled}
    />
  </div>
  {#if later.on}
    <div class="chips" role="group" aria-label="When later" aria-describedby="{id}-hint">
      {#each chips as chip (chip.id)}
        <button
          class="chip"
          type="button"
          aria-pressed={chip.id === chosen}
          disabled={disabled || !chip.usable}
          onclick={() => later.choose(chip.id)}
          ontouchstart={() => {}}>{chip.label}</button
        >
      {/each}
    </div>
    {#if chosen === 'pick'}
      {#if repeats}
        <Field label="Time" type="time" bind:value={later.clock} error={later.error} {disabled} />
      {:else}
        <Field label="Time" type="datetime-local" bind:value={later.at} error={later.error} {disabled} />
      {/if}
    {/if}
    <p class="hint" id="{id}-hint">{later.hint(kind, usage, now)}</p>
    {#if kind === 'agent'}
      <Switch label="Repeat" note="Each run gets its own worktree" bind:checked={later.repeat} {disabled} />
    {/if}
  {/if}
</section>

<style>
  .when {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 20px;
    padding-bottom: 16px;
    border-top: 1px solid var(--border);
  }

  .timing {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .label {
    margin: 0;
    color: var(--soft);
    font-size: 13px;
    font-weight: 500;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap);
    margin-top: 4px;
  }

  .chip {
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--edge);
    border-radius: var(--radius-control);
    background: none;
    color: var(--soft);
    font: inherit;
    font-size: 15px;
  }

  .chip:active {
    background: var(--selected);
  }

  :global(html.pointing) .chip:not([aria-pressed='true']):not(:disabled):hover {
    background: var(--hover);
  }

  .chip[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--text);
    font-weight: 500;
  }

  .chip:disabled {
    opacity: 0.4;
  }

  .hint {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }
</style>
