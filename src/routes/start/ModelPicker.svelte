<script lang="ts">
  import type { StartForm } from '../../lib/startForm.svelte'
  import { ANOTHER_MODEL } from '../../lib/startModels.svelte'
  import Field from '../../lib/ui/Field.svelte'
  import Picker from './Picker.svelte'

  let { form }: { form: StartForm } = $props()

  const AS_TYPED = { autocapitalize: 'off', autocorrect: 'off', spellcheck: false } as const

  const models = $derived(form.models.of(form.agent))

  const nameOf = (value: string) => {
    if (value === '') {
      return "The agent's default"
    }
    return value === ANOTHER_MODEL ? 'Another model…' : value
  }
</script>

{#if models.length === 0}
  <Field
    label="Model"
    placeholder="The agent's default"
    {...AS_TYPED}
    bind:value={form.model}
    disabled={form.sending}
  />
{:else}
  <div class="model">
    <Picker
      label="Model"
      choices={{ kind: 'ready', items: ['', ...models, ANOTHER_MODEL] }}
      bind:value={() => form.modelChoice, (value) => form.chooseModel(value)}
      of={(value) => ({ value, name: nameOf(value) })}
      error={null}
      empty=""
      disabled={form.sending}
    />
    {#if form.modelChoice === ANOTHER_MODEL}
      <Field
        label="Model name"
        placeholder="As the agent names it"
        {...AS_TYPED}
        bind:value={form.model}
        disabled={form.sending}
      />
    {/if}
  </div>
{/if}

<style>
  .model {
    display: flex;
    flex-direction: column;
  }
</style>
