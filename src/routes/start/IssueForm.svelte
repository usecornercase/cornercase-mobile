<script lang="ts">
  import { untrack } from 'svelte'
  import { commands, type AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import { FlowStart, type StartMode } from '../../lib/flowStart.svelte'
  import { placeKey, type StartForm } from '../../lib/startForm.svelte'
  import { buttonWords } from '../../lib/startLater'
  import type { StartLater } from '../../lib/startLater.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Field from '../../lib/ui/Field.svelte'
  import Segmented from '../../lib/ui/Segmented.svelte'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import AccountPicker from './AccountPicker.svelte'
  import AgentPicker from './AgentPicker.svelte'
  import FlowPicker from './FlowPicker.svelte'
  import FormFrame from './FormFrame.svelte'
  import ModelPicker from './ModelPicker.svelte'
  import Picker from './Picker.svelte'
  import UsageNote from './UsageNote.svelte'
  import When from './When.svelte'

  let {
    form,
    later,
    sendable,
    usage = [],
    flows = new FlowStart(form, commands),
  }: { form: StartForm; later: StartLater; sendable: boolean; usage?: AccountUsage[]; flows?: FlowStart } = $props()

  const MODES: [StartMode, string][] = [
    ['agent', 'Agent'],
    ['flow', 'Flow'],
  ]

  const starting = $derived(form.issue)
  const chosen = $derived(form.chosenPlace)
  const inFlow = $derived(flows.mode === 'flow')
  const project = $derived(
    form.projects.kind === 'ready' ? form.projects.items.find((choice) => choice.id === form.project)?.name : undefined,
  )

  $effect(() => {
    void form.projects
    untrack(() => void flows.look())
  })

  const send = () => void (later.on ? later.scheduleIssue(flows) : inFlow ? flows.start() : form.startIssue())
</script>

<FormFrame problem={form.formError} onsubmit={send}>
  {#if starting !== null}
    <div class="issue">
      <p class="line">
        <span class="key">{starting.issue.key}</span>
        {#if project !== undefined}
          <span class="project">{project}</span>
        {/if}
      </p>
      <p class="name">{starting.issue.title}</p>
    </div>
  {/if}
  {#if flows.offered}
    <Segmented
      label="Who works"
      options={MODES}
      bind:value={() => flows.mode, (mode) => void flows.use(mode)}
      disabled={form.sending}
    />
  {/if}
  <div class="where">
    <Picker
      label="Where"
      choices={flows.placeChoices}
      bind:value={() => form.place, (place) => void flows.moveTo(place)}
      of={(place) => ({ value: placeKey(place), name: form.placeName(place) })}
      error={form.placeError}
      empty="There is no place to start an agent on this issue."
      disabled={form.sending}
    />
    {#if chosen?.worktree}
      <Field label="Branch" placeholder={form.issueBranch} bind:value={form.branch} disabled={form.sending} />
      {#if form.issueBranch === ''}
        <p class="note">Left empty, cornercase names the branch.</p>
      {/if}
      {#if inFlow}
        <p class="note">The flow's team works in its own worktree on this branch.</p>
      {:else}
        <p class="note">The agent works in its own worktree on this branch. If the project's folder is not the root of a
          git repository, it starts in a new tab there instead.</p>
      {/if}
    {:else if chosen !== undefined}
      <p class="note">The agent starts in a new tab there.</p>
    {/if}
  </div>
  {#if inFlow}
    <FlowPicker {flows} disabled={form.sending} />
  {:else}
    <AgentPicker {form} />
    <AccountPicker label="Account" accounts={form.accounts} agent={form.agent} disabled={form.sending} />
    <UsageNote
      accounts={usage}
      agent={form.agent}
      chosen={form.accounts.chosen(form.agent)}
      raised={form.pickersLeaveRoom}
    />
    {#if later.on}
      <p class="note instead">A scheduled agent runs with its default model.</p>
    {:else}
      <ModelPicker {form} />
    {/if}
  {/if}
  {#if starting !== null}
    <details class="prompt">
      <summary class="summary">Prompt cornercase will use</summary>
      <p class="said">{starting.prompt}</p>
    </details>
  {/if}
  {#if !inFlow && later.on}
    <p class="note instead">A scheduled issue starts with its own prompt only.</p>
  {:else if !inFlow}
    <div class="words">
      <TextArea
        label="Your words"
        placeholder="Optional"
        bind:value={form.prompt}
        error={null}
        disabled={form.sending}
      />
      <p class="note">The agent gets the issue's prompt, a blank line, then these words.</p>
    </div>
  {/if}
  <When {later} kind={inFlow ? 'flow' : 'issue'} {usage} disabled={form.sending} />
  {#snippet button()}
    <Button type="submit" resting={!sendable || (!inFlow && form.noAgents)} busy={form.sending}>
      {buttonWords(later.on, form.sending)}
    </Button>
  {/snippet}
</FormFrame>

<style>
  .issue,
  .where,
  .words {
    display: flex;
    flex-direction: column;
  }

  .issue {
    gap: 4px;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap);
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .key {
    font-family: var(--font-mono);
  }

  .project {
    overflow-wrap: anywhere;
  }

  .name {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .note {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .instead {
    padding-bottom: 22px;
  }

  .summary {
    min-height: 44px;
    color: var(--accent);
    font-size: 14px;
    line-height: 44px;
  }

  .said {
    margin: 0;
    color: var(--soft);
    font-size: 13px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
