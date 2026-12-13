<script lang="ts">
  import type { RowStatus } from '../machineRows'
  import Button from './Button.svelte'
  import DemoTag from './DemoTag.svelte'
  import Icon from './Icon.svelte'
  import Spinner from './Spinner.svelte'
  import ToneDot from './ToneDot.svelte'
  import ToolButton from './ToolButton.svelte'

  let {
    name,
    demo,
    shown,
    active,
    checking,
    rejected,
    onpick,
    onrescan,
    onedit,
  }: {
    name: string
    demo: boolean
    shown: RowStatus
    active: boolean
    checking: boolean
    rejected: boolean
    onpick: () => void
    onrescan: () => void
    onedit: () => void
  } = $props()
</script>

{#snippet about()}
  <span class="mark">
    {#if checking}
      <Spinner />
    {:else}
      <ToneDot tone={shown.tone} pulsing={shown.pulsing} />
    {/if}
  </span>
  <span class="lines">
    <span class="title">
      <span class="name">{name}</span>
      {#if demo}
        <DemoTag />
      {/if}
    </span>
    <span class="text {shown.tone}">{shown.text}</span>
    {#if shown.detail !== undefined}
      <span class="detail">{shown.detail}</span>
    {/if}
  </span>
{/snippet}

<li class="machine" class:active>
  <div class="head">
    {#if active}
      <div class="pick" aria-current="true">{@render about()}</div>
    {:else}
      <button class="pick" type="button" onclick={onpick} ontouchstart={() => {}}>{@render about()}</button>
    {/if}
    {#if rejected}
      <Button tone="plain" compact onclick={onrescan}>Scan again</Button>
    {/if}
    {#if active}
      <span class="check"><Icon name="check" size={20} /></span>
    {/if}
    <ToolButton icon="info" size={22} label={`About ${name}`} onclick={onedit} />
  </div>
  {#if shown.failures.length > 0}
    <details class="failures">
      <summary class="summary">Errors by route</summary>
      <ul class="routes">
        {#each shown.failures as failure (failure.address)}
          <li class="route">
            <span class="address">{failure.address}</span>
            <span class="message">{failure.message}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</li>

<style>
  .machine {
    display: flex;
    flex-direction: column;
    padding: 0 var(--inset) 0 var(--inset-wide);
  }

  .active {
    background: var(--panel);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-height: 64px;
  }

  .pick {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--inset);
    min-width: 0;
    min-height: 64px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  button.pick:active {
    background: var(--hover);
  }

  :global(html.pointing) button.pick:hover {
    background: var(--hover);
  }

  .mark {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 12px;
  }

  .lines {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .text,
  .detail {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .text {
    font-size: 14px;
  }

  .done {
    color: var(--done);
  }

  .failed {
    color: var(--failed);
  }

  .quiet {
    color: var(--muted);
  }

  .working {
    color: var(--soft);
  }

  .detail {
    color: var(--muted);
    font-size: 12px;
  }

  .check {
    display: flex;
    flex: none;
    color: var(--accent);
  }

  .failures {
    padding: 0 0 var(--gap) calc(12px + var(--inset));
  }

  .summary {
    min-height: 44px;
    color: var(--soft);
    font-size: 14px;
    line-height: 44px;
  }

  .routes {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .route {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
  }

  .address {
    color: var(--text);
    font-family: var(--font-mono);
  }

  .message {
    color: var(--muted);
  }
</style>
