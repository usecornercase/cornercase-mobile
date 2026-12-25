<script lang="ts">
  import TextArea from '../../lib/ui/TextArea.svelte'
  import ToolButton from '../../lib/ui/ToolButton.svelte'

  let {
    draft = $bindable(),
    error,
    onsave,
    oncancel,
  }: {
    draft: string
    error: string | null
    onsave: () => void
    oncancel: () => void
  } = $props()

  let closed = false

  const close = (how: () => void) => {
    closed = true
    how()
    setTimeout(() => (closed = false))
  }

  const focused = (row: HTMLElement) => {
    const field = row.querySelector('textarea')
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }

  const pressed = (event: KeyboardEvent) => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) {
      return
    }
    event.preventDefault()
    close(event.key === 'Enter' ? onsave : oncancel)
  }

  const left = (event: FocusEvent) => {
    if (!closed && document.activeElement !== event.target) {
      setTimeout(onsave)
    }
  }
</script>

<li class="edit" {@attach focused}>
  <div class="line">
    <div class="field">
      <TextArea label="Edit the item" enterkeyhint="done" bind:value={draft} onkeydown={pressed} onblur={left} />
    </div>
    <ToolButton label="Cancel" icon="x" size={18} onmousedown={(event) => event.preventDefault()} onclick={() => close(oncancel)} />
  </div>
  {#if error !== null}
    <p class="error" role="alert">{error}</p>
  {/if}
</li>

<style>
  .edit {
    margin: 0 calc(-1 * var(--gutter));
    padding: 4px calc(var(--gutter) - 8px) 4px var(--gutter);
    border-bottom: 1px solid var(--border);
  }

  .line {
    display: flex;
    align-items: center;
    gap: 1px;
  }

  .field {
    flex: 1;
    min-width: 0;
  }

  .error {
    margin: 4px 0;
    color: var(--failed);
    font-size: 13px;
    line-height: 16px;
    overflow-wrap: anywhere;
  }
</style>
