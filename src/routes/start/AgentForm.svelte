<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import type { StartForm } from '../../lib/startForm.svelte'
  import { buttonWords } from '../../lib/startLater'
  import type { StartLater } from '../../lib/startLater.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Field from '../../lib/ui/Field.svelte'
  import Switch from './Switch.svelte'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import AccountPicker from './AccountPicker.svelte'
  import AgentPicker from './AgentPicker.svelte'
  import FormFrame from './FormFrame.svelte'
  import ModelPicker from './ModelPicker.svelte'
  import UsageNote from './UsageNote.svelte'
  import When from './When.svelte'
  import WorkspacePicker from './WorkspacePicker.svelte'

  let {
    form,
    later,
    sendable,
    usage = [],
  }: { form: StartForm; later: StartLater; sendable: boolean; usage?: AccountUsage[] } = $props()

  const routine = $derived(later.on && later.repeat)

  const send = () => void (later.on ? later.schedule() : form.start())
</script>

<FormFrame problem={form.formError} onsubmit={send}>
  <WorkspacePicker {form} />
  <div class="where">
    {#if routine}
      <p class="note">Each run starts in a new worktree of this workspace's project, from its default branch.</p>
    {:else}
      <Switch label="Own worktree" bind:checked={form.ownWorktree} disabled={form.sending} />
      {#if form.ownWorktree}
        <Field label="Branch" bind:value={form.branch} error={form.branchError} disabled={form.sending} />
        <p class="note">The agent works in its own worktree on this branch, made from the workspace's project.</p>
      {:else}
        <p class="note">The agent starts in a new tab in this workspace.</p>
      {/if}
    {/if}
  </div>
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
  <TextArea label="Prompt" bind:value={form.prompt} error={form.promptError} disabled={form.sending} />
  <When {later} kind="agent" {usage} disabled={form.sending} />
  {#snippet button()}
    <Button type="submit" resting={!sendable || form.noAgents || form.noWorkspaces} busy={form.sending}>
      {buttonWords(later.on, form.sending)}
    </Button>
  {/snippet}
</FormFrame>

<style>
  .where {
    display: flex;
    flex-direction: column;
    padding-bottom: 22px;
  }

  .note {
    margin: 0;
    color: var(--muted);
    font-size: 13px;
  }

  .instead {
    padding-bottom: 22px;
  }
</style>
