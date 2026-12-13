<script lang="ts">
  import { nextRun, routineLine, type Entry } from '../../lib/scheduled'
  import Button from '../../lib/ui/Button.svelte'
  import Sheet from '../../lib/ui/Sheet.svelte'

  let {
    routine,
    now,
    resting,
    anchor = null,
    oncancel,
    onconfirm,
  }: {
    routine: Entry
    now: number
    resting: boolean
    anchor?: HTMLElement | null
    oncancel: () => void
    onconfirm: () => void
  } = $props()
</script>

<Sheet label={routine.label} {anchor} {oncancel}>
  <h2 class="title">{routine.label}</h2>
  <p class="line">{routineLine(routine)}</p>
  <p class="line">{nextRun(routine, now)}</p>
  <div class="actions">
    <Button tone="plain" onclick={oncancel}>Cancel</Button>
    <Button tone="primary" {resting} onclick={onconfirm}>{routine.paused ? 'Resume' : 'Pause'}</Button>
  </div>
</Sheet>

<style>
  .title {
    margin: 0 0 4px;
    color: var(--text);
    font-size: 17px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .line {
    margin: 0;
    color: var(--soft);
    font-size: 15px;
    line-height: 20px;
  }

  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin-top: var(--inset);
  }
</style>
