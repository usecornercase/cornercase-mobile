<script lang="ts">
  import Icon from '../../lib/ui/Icon.svelte'
  import Meter from '../../lib/ui/Meter.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import ToneDot from '../../lib/ui/ToneDot.svelte'
  import { footerLines, severityTone } from '../../lib/usage'
  import type { UsageState } from '../../lib/usage.svelte'

  let { usage, onall }: { usage: UsageState; onall: () => void } = $props()

  const shown = $derived(usage.of('machine'))
  const lines = $derived(footerLines(usage.accounts))
  const answered = $derived(shown.usage !== null || shown.error !== null)
</script>

<section class="usage" aria-label="Usage">
  <div class="head">
    <span class="title">Usage</span>
    <button class="all" type="button" onclick={onall} ontouchstart={() => {}}>
      All limits<Icon name="chevron-right" size={14} />
    </button>
  </div>
  {#if lines.length > 0}
    <ul class="lines">
      {#each lines as line (line.key)}
        {@const tone = severityTone(line.severity)}
        <li class="line {tone}">
          <span class="row">
            <span class="name">
              {#if line.active}<ToneDot tone="done" />{/if}
              {line.name}
              {#if line.active}<span class="spoken">, agents start with it</span>{/if}
            </span>
            <span class="value">{line.percent}% {line.label}</span>
          </span>
          <Meter percent={line.percent} {tone} />
        </li>
      {/each}
    </ul>
  {:else if shown.reading}
    <p class="note"><Spinner />Reading the limits…</p>
  {:else if answered}
    <p class="note">{shown.error ?? 'No plan limits to show'}</p>
  {/if}
</section>

<style>
  .usage {
    margin-top: auto;
    padding: var(--inset-wide) var(--inset) 0;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap);
  }

  .title {
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
  }

  .all {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: 13px;
  }

  .all:active {
    opacity: 0.7;
  }

  :global(html.pointing) .all:hover:not(:active) {
    opacity: 0.85;
  }

  .lines {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--gap);
    margin-bottom: 6px;
    color: var(--soft);
    font-size: 14px;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .value {
    flex: none;
  }

  .waiting .value {
    color: var(--waiting);
  }

  .failed .value {
    color: var(--failed);
  }

  .note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }
</style>
