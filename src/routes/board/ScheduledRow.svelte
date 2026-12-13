<script lang="ts">
  import { span } from '../../lib/board'
  import { boardLine, whenOf, type Entry } from '../../lib/scheduled'
  import StatusDot from '../../lib/ui/StatusDot.svelte'
  import EntryRow from '../scheduled/EntryRow.svelte'

  let { entry, now, onopen }: { entry: Entry; now: number; onopen: () => void } = $props()
</script>

<EntryRow title={entry.label} sub={boardLine(entry, now)} dense onclick={() => onopen()}>
  {#snippet mark()}<StatusDot status="failed" />{/snippet}
  {#snippet right()}{span(now - whenOf(entry))}{/snippet}
</EntryRow>
