<script lang="ts">
  import * as haptics from '@tauri-apps/plugin-haptics'
  import * as opener from '@tauri-apps/plugin-opener'
  import { tap } from '../../lib/haptics'
  import { follow, opensOut } from '../../lib/links'
  import { branches, checksLine, colourOf, conflictLine, footnote, reference, stateTag, words } from '../../lib/pullRequest'
  import type { PullRequestState } from '../../lib/pullRequest.svelte'
  import { watchPullRefresh } from '../../lib/pullRefresh'
  import Button from '../../lib/ui/Button.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import CheckRow from './CheckRow.svelte'

  const TICK_MS = 10_000

  let {
    pull,
    area,
    onpull,
  }: {
    pull: PullRequestState
    area: HTMLElement | null
    onpull: (pulled: number) => void
  } = $props()

  let now = $state(Date.now())

  const read = $derived(pull.read)
  const shown = $derived(read?.pull_request ?? null)
  const tag = $derived(shown === null ? null : stateTag(shown.state))
  const spoken = $derived(shown === null ? null : words(shown.provider))

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), TICK_MS)
    return () => clearInterval(timer)
  })

  $effect(() => {
    if (area === null) return
    return watchPullRefresh(area, {
      top: () => window.scrollY <= 0,
      onpull,
      onrefresh: () => {
        void tap(haptics)
        void pull.refresh()
      },
    })
  })
</script>

{#snippet asking()}
  <p class="foot"><Spinner /> Asking the machine…</p>
{/snippet}

{#if read !== null}
  {#if shown !== null && tag !== null && spoken !== null}
    <article class="card">
      <p class="number">{reference(shown)}</p>
      <h2 class="title">{shown.title}</h2>
      <div class="where">
        <span class="tag" style:color={colourOf(tag.tone)}><Icon name="git-pull-request" size={16} />{tag.text}</span>
        {#if branches(read) !== null}
          <span class="branches">{branches(read)}</span>
        {/if}
      </div>
      {#if conflictLine(shown) !== null}
        <p class="conflicts">{conflictLine(shown)}</p>
      {/if}
    </article>
    <section class="checks">
      <h3 class="heading">{checksLine(shown)}</h3>
      {#each shown.all_checks ?? [] as check, index (index)}
        <CheckRow {check} />
      {/each}
    </section>
    {#if opensOut(shown.url)}
      <Button tone="plain" onclick={() => void follow(opener, shown.url)}>
        Open on {spoken.site}
        <Icon name="external-link" size={16} />
      </Button>
    {/if}
  {:else}
    <p class="reason">{read.reason ?? 'No pull request'}</p>
  {/if}
{/if}
{#if pull.loading}
  {@render asking()}
{:else if pull.failed !== null}
  <p class="foot">{pull.failed}</p>
{:else if read !== null && pull.askedAt !== null}
  <p class="foot">{footnote(read, pull.askedAt, now)}</p>
{/if}

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    padding: var(--inset-wide);
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--panel);
  }

  .number,
  .title,
  .conflicts,
  .heading,
  .reason,
  .foot {
    margin: 0;
  }

  .number {
    color: var(--muted);
    font-size: 13px;
  }

  .title {
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .where {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap);
    align-items: center;
  }

  .tag {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    padding: 4px 8px;
    border-radius: var(--radius-chip);
    background: color-mix(in srgb, currentColor 14%, transparent);
    font-size: 14px;
    font-weight: 600;
  }

  .branches {
    color: var(--soft);
    font-family: var(--font-mono);
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .conflicts {
    color: var(--waiting);
    font-size: 14px;
  }

  .checks {
    display: flex;
    flex-direction: column;
  }

  .heading {
    padding-bottom: var(--gap);
    color: var(--muted);
    font-size: 14px;
    font-weight: 600;
  }

  .reason {
    color: var(--muted);
    font-size: 14px;
  }

  .reason::first-letter {
    text-transform: uppercase;
  }

  .foot {
    display: flex;
    gap: var(--gap);
    align-items: center;
    justify-content: center;
    color: var(--muted);
    font-size: 14px;
    text-align: center;
  }
</style>
