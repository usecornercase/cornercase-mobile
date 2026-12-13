<script lang="ts" generics="V extends string">
  let {
    label,
    options,
    value = $bindable(),
    disabled = false,
    counts = {},
  }: {
    label: string
    options: [V, string][]
    value: V
    disabled?: boolean
    counts?: Partial<Record<V, number>>
  } = $props()
</script>

<div class="actions" role="group" aria-label={label}>
  {#each options as [name, words] (name)}
    <button
      class="action"
      type="button"
      aria-pressed={value === name}
      {disabled}
      onclick={() => (value = name)}
      ontouchstart={() => {}}
    >
      {words}
      {#if (counts[name] ?? 0) > 0}
        <span class="count">{counts[name]}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  .actions {
    display: flex;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--field);
  }

  .action {
    display: inline-flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    border: 0;
    border-radius: calc(var(--radius-control) - 2px);
    background: none;
    color: var(--soft);
    font: inherit;
    font-size: 15px;
  }

  .action:active {
    background: var(--hover);
  }

  :global(html.pointing) .action:not([aria-pressed='true']):hover {
    background: var(--hover);
  }

  .action[aria-pressed='true'] {
    background: var(--selected);
    color: var(--text);
    font-weight: 500;
  }

  .count {
    box-sizing: border-box;
    min-width: 20px;
    height: 17px;
    margin-left: 6px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--selected);
    color: var(--soft);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    font-weight: 400;
    line-height: 17px;
  }

  .action:disabled {
    opacity: 0.6;
  }
</style>
