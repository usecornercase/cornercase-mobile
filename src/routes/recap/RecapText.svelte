<script lang="ts">
  import * as opener from '@tauri-apps/plugin-opener'
  import type { AgentRow_Serialize as AgentRow } from '../../lib/bindings'
  import { follow } from '../../lib/links'
  import { type Block, type Piece, type Target, target } from '../../lib/recap'

  let {
    blocks,
    agents,
    onagent,
    onpull,
  }: {
    blocks: Block[]
    agents: AgentRow[]
    onagent: (pane: number) => void
    onpull: (workspace: number, title: string, boot: string) => void
  } = $props()

  const go = (to: Target) => {
    if (to.kind === 'agent') {
      onagent(to.pane)
    } else if (to.kind === 'pull') {
      onpull(to.workspace, to.title, to.boot)
    } else {
      void follow(opener, to.url)
    }
  }
</script>

{#snippet pieces(all: Piece[])}
  {#each all as piece, at (at)}
    {#if piece.kind === 'code'}
      <code>{piece.value}</code>
    {:else if piece.kind === 'text'}
      {#if piece.strong}<strong>{piece.value}</strong>{:else}{piece.value}{/if}
    {:else}
      {@const to = target(piece.place, agents)}
      {#if to === null}
        <span class="gone" class:pull={piece.place.pull} class:strong={piece.strong}>{piece.place.label}</span>
      {:else}
        <button
          type="button"
          class="place"
          class:pull={piece.place.pull}
          class:strong={piece.strong}
          onclick={() => go(to)}
          ontouchstart={() => {}}>{piece.place.label}</button
        >
      {/if}
    {/if}
  {/each}
{/snippet}

<div class="text">
  {#each blocks as block, at (at)}
    {#if block.kind === 'heading'}
      <h2 class="section">
        {#if block.tone !== null}<span class="dot {block.tone}" aria-hidden="true"></span>{/if}
        <span>{@render pieces(block.pieces)}</span>
      </h2>
    {:else}
      <p class="line">{@render pieces(block.pieces)}</p>
    {/if}
  {/each}
</div>

<style>
  .text {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .section {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 0 -4px;
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
  }

  .section:first-child {
    margin-top: 0;
  }

  .dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .needs {
    background: var(--waiting);
  }

  .progress {
    background: var(--working);
  }

  .done {
    background: var(--done);
  }

  .line {
    margin: 0;
    color: var(--text);
    font-size: 15px;
    line-height: 22px;
    overflow-wrap: anywhere;
  }

  code {
    font-family: var(--font-mono);
    font-size: 14px;
  }

  .place {
    display: inline;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    text-align: start;
    overflow-wrap: anywhere;
  }

  .pull,
  .strong {
    font-weight: 600;
  }

  :global(html.pointing) .place:hover {
    text-decoration: underline;
  }
</style>
