<script lang="ts">
  import { ESC } from '../../lib/keys'
  import Button from '../../lib/ui/Button.svelte'
  import Sheet from '../../lib/ui/Sheet.svelte'

  let {
    label,
    anchor = null,
    oncancel,
    onesc,
    onclose,
  }: {
    label: string
    anchor?: HTMLElement | null
    oncancel: () => void
    onesc: () => void
    onclose: () => void
  } = $props()
</script>

<Sheet {label} {anchor} {oncancel}>
  <h2 class="title">{label}</h2>
  <div class="actions">
    <Button tone="plain" label={ESC.name} onclick={onesc}>{ESC.label}</Button>
    <Button tone="plain" onclick={onclose}>Close</Button>
  </div>
  <button class="spoken" type="button" onclick={oncancel}>Cancel</button>
</Sheet>

<style>
  .title {
    margin: 0;
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin-top: var(--inset);
  }
</style>
