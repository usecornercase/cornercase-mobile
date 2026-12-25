<script lang="ts">
  import { untrack } from 'svelte'
  import { composes } from '../../lib/keys'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import ToolButton from '../../lib/ui/ToolButton.svelte'

  let {
    draft = $bindable(),
    tapped,
    onsave,
    oncancel,
  }: {
    draft: string
    tapped: boolean
    onsave: () => void
    oncancel: () => void
  } = $props()

  let closed = false

  const close = (how: () => void) => {
    closed = true
    how()
    setTimeout(() => (closed = false))
  }

  const focus = (field: HTMLTextAreaElement | null) => {
    field?.focus()
    field?.setSelectionRange(field.value.length, field.value.length)
  }

  const opened = (row: HTMLElement) => {
    row.addEventListener('focusout', (event) => left(row, event))
    if (untrack(() => tapped)) {
      focus(row.querySelector('textarea'))
    }
  }

  const pressed = (event: KeyboardEvent) => {
    if (composes(event) || (event.key !== 'Enter' && event.key !== 'Escape')) {
      return
    }
    event.preventDefault()
    close(event.key === 'Enter' ? onsave : oncancel)
  }

  const left = (row: HTMLElement, event: FocusEvent) => {
    const inside = row.contains(event.relatedTarget as Node | null)
    if (!closed && !inside && document.activeElement !== event.target) {
      setTimeout(onsave)
    }
  }
</script>

<li class="edit" {@attach opened}>
  <div class="line">
    <div class="field">
      <TextArea label="Edit the item" enterkeyhint="done" bind:value={draft} onkeydown={pressed} />
    </div>
    <ToolButton label="Cancel" icon="x" size={18} onmousedown={(event) => event.preventDefault()} onclick={() => close(oncancel)} />
  </div>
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
</style>
