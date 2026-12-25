<script lang="ts">
  import type { TodoItem_Serialize as TodoItem } from '../../lib/bindings'
  import type { TodoState } from '../../lib/todo.svelte'
  import Icon from '../../lib/ui/Icon.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import TodoEdit from './TodoEdit.svelte'
  import TodoRow from './TodoRow.svelte'

  let {
    todo,
    connected,
    below = 0,
    onstart,
  }: {
    todo: TodoState
    connected: boolean
    below?: number
    onstart: (text: string) => void
  } = $props()

  const items = $derived(todo.items)
  const pending = $derived(todo.pending)
  const checked = $derived(todo.checked)
  const blank = $derived(todo.draft.trim() === '')

  const submit = (event: SubmitEvent) => {
    event.preventDefault()
    if (connected) {
      void todo.add()
    }
  }

  const check = (item: TodoItem) => () => void todo.check(item)
  const start = (item: TodoItem) => () => onstart(item.text)

  const save = (item: TodoItem) => () => {
    if (connected) {
      void todo.saveEdit(item.id)
    }
  }
</script>

{#snippet row(item: TodoItem, resting: boolean, onstart?: () => void)}
  {#if todo.editing?.id === item.id}
    <TodoEdit bind:draft={todo.editing.draft} tapped={todo.editing.tapped} onsave={save(item)} oncancel={() => todo.cancelEdit()} />
  {:else}
    <TodoRow
      {item}
      ticked={todo.ticked(item)}
      {resting}
      oncheck={check(item)}
      onedit={() => todo.edit(item)}
      {onstart}
    />
  {/if}
{/snippet}

<section class="screen" style:--below="{below}px">
  <h1 class="title">TODO</h1>
  <form class="add" onsubmit={submit}>
    <input
      class="field"
      type="text"
      aria-label="Add an idea"
      placeholder="Add an idea…"
      autocomplete="off"
      enterkeyhint="done"
      bind:value={todo.draft}
      oninput={() => (todo.addError = null)}
    />
    <button
      class="plus"
      type="submit"
      aria-label="Add"
      aria-busy={todo.adding ? 'true' : undefined}
      disabled={!connected || blank || todo.adding}
      onmousedown={(event) => event.preventDefault()}
      ontouchstart={() => {}}
    >
      {#if todo.adding}<Spinner />{:else}<Icon name="plus" size={18} />{/if}
    </button>
  </form>
  {#if todo.addError !== null}
    <p class="error" role="alert">{todo.addError}</p>
  {/if}
  {#if !connected}
    <p class="note">Not connected to the machine. What you type stays here until it connects.</p>
  {/if}
  {#if items === null}
    {#if connected}
      <p class="note"><Spinner />Getting the list…</p>
    {/if}
  {:else if items.length === 0}
    <p class="note">Nothing on the list yet.</p>
  {:else}
    {#if pending.length === 0}
      <p class="note">Nothing left to do.</p>
    {:else}
      <ul class="list">
        {#each pending as item (item.id)}
          {@render row(item, !connected, start(item))}
        {/each}
      </ul>
    {/if}
    {#if checked.length > 0}
      <button
        class="fold"
        type="button"
        aria-expanded={todo.unfolded}
        aria-label="Checked off, {checked.length}"
        onclick={() => (todo.unfolded = !todo.unfolded)}
        ontouchstart={() => {}}
      >
        <Icon name={todo.unfolded ? 'chevron-down' : 'chevron-right'} size={16} />
        <span>Checked off · {checked.length}</span>
      </button>
      {#if todo.unfolded}
        <ul class="list">
          {#each checked as item (item.id)}
            {@render row(item, !connected || todo.settling(item))}
          {/each}
        </ul>
      {/if}
    {/if}
  {/if}
  <p class="foot">
    The same list as on the machine. <span class="play"><Icon name="play" size={12} /></span> opens Start with the
    item as the prompt.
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

  .add {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-height: 44px;
    margin: 0 0 10px;
    padding: 4px 4px 4px 12px;
    border: 1px solid var(--edge);
    border-radius: var(--radius-control);
    background: var(--field);
  }

  .add:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 32%, transparent);
  }

  .field {
    flex: 1;
    min-width: 0;
    min-height: 34px;
    padding: 0;
    border: none;
    outline: none;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 16px;
    -webkit-user-select: text;
    user-select: text;
  }

  .field::placeholder {
    color: var(--muted);
  }

  .plus {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: var(--brand);
    color: var(--on-brand);
  }

  .plus:active {
    background: var(--brand-hover);
  }

  :global(html.pointing) .plus:hover:not(:disabled) {
    background: var(--brand-hover);
  }

  .plus:disabled {
    opacity: 0.5;
  }

  .error {
    margin: 0 0 10px;
    color: var(--failed);
    font-size: 13px;
    line-height: 16px;
    overflow-wrap: anywhere;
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

  .fold {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control);
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    text-align: left;
  }

  .fold:active {
    background: var(--hover);
  }

  :global(html.pointing) .fold:hover {
    background: var(--hover);
  }

  .foot {
    margin: auto 0 0;
    padding-top: 16px;
    color: var(--muted);
    font-size: 14px;
  }

  .play {
    display: inline-flex;
    vertical-align: -1px;
  }

  .play :global(svg) {
    fill: currentColor;
  }
</style>
