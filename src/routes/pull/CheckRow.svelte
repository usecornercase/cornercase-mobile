<script lang="ts">
  import * as opener from '@tauri-apps/plugin-opener'
  import type { PullCheck_Serialize as PullCheck } from '../../lib/bindings'
  import { follow, opensOut } from '../../lib/links'
  import { checkName, colourOf, faceOf, outcomeTone, outcomeWord } from '../../lib/pullRequest'
  import StatusDot from '../../lib/ui/StatusDot.svelte'

  let { check }: { check: PullCheck } = $props()

  const word = $derived(outcomeWord(check.outcome))
  const linked = $derived(opensOut(check.url))
</script>

{#snippet line()}
  <span class="dot" aria-hidden="true"><StatusDot status={faceOf(check.outcome)} /></span>
  <span class="name">{check.name}</span>
  {#if check.workflow !== ''}
    <span class="workflow">{check.workflow}</span>
  {/if}
  {#if word !== null}
    <span class="outcome" style:color={colourOf(outcomeTone(check.outcome))}>{word}</span>
  {/if}
{/snippet}

{#if linked}
  <button
    class="check"
    type="button"
    aria-label={checkName(check)}
    onclick={() => void follow(opener, check.url)}
    ontouchstart={() => {}}
  >
    {@render line()}
  </button>
{:else}
  <div class="check" role="img" aria-label={checkName(check)}>{@render line()}</div>
{/if}

<style>
  .check {
    display: flex;
    gap: var(--inset);
    align-items: center;
    width: 100%;
    min-height: 48px;
    padding: 0;
    border: none;
    border-bottom: 1px solid var(--border);
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  button.check:active,
  :global(html.pointing) button.check:hover {
    background: var(--hover);
  }

  .dot {
    display: flex;
    flex: none;
  }

  .name {
    overflow: hidden;
    min-width: 0;
    font-size: 17px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .workflow {
    flex: none;
    color: var(--muted);
    font-size: 13px;
  }

  .outcome {
    flex: none;
    margin-left: auto;
    font-size: 14px;
  }
</style>
