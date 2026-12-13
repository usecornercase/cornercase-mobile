<script lang="ts">
  let { steps }: { steps: { title: string; detail: string }[] } = $props()
</script>

<ol class="steps">
  {#each steps as step, index (step.title)}
    <li class="step">
      <span class="number" aria-hidden="true">{index + 1}</span>
      <div class="words">
        <p class="title">{step.title}</p>
        <p class="detail">{step.detail}</p>
      </div>
    </li>
  {/each}
</ol>

<style>
  .steps {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    align-items: flex-start;
    gap: var(--inset);
  }

  .number {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 14px;
    font-weight: 600;
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .title {
    margin: 0;
    color: var(--text);
    font-size: 16px;
    font-weight: 600;
  }

  .detail {
    margin: 0;
    color: var(--muted);
    font-size: 14px;
  }
</style>
