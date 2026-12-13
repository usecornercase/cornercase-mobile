<script lang="ts">
  import type { AccountUsage_Serialize as AccountUsage } from '../../lib/bindings'
  import type { StartForm } from '../../lib/startForm.svelte'
  import Button from '../../lib/ui/Button.svelte'
  import Field from '../../lib/ui/Field.svelte'
  import Switch from './Switch.svelte'
  import TextArea from '../../lib/ui/TextArea.svelte'
  import AccountPicker from './AccountPicker.svelte'
  import AgentPicker from './AgentPicker.svelte'
  import FormFrame from './FormFrame.svelte'
  import ModelPicker from './ModelPicker.svelte'
  import UsageNote from './UsageNote.svelte'
  import WorkspacePicker from './WorkspacePicker.svelte'

  let {
    form,
    sendable,
    usage = [],
  }: { form: StartForm; sendable: boolean; usage?: AccountUsage[] } = $props()
</script>

<FormFrame problem={form.formError} onsubmit={() => void form.start()}>
  <WorkspacePicker {form} />
  <div class="where">
    <Switch label="Own worktree" bind:checked={form.ownWorktree} disabled={form.sending} />
    {#if form.ownWorktree}
      <Field label="Branch" bind:value={form.branch} error={form.branchError} disabled={form.sending} />
      <p class="note">The agent works in its own worktree on this branch, made from the workspace's project.</p>
    {:else}
      <p class="note">The agent starts in a new tab in this workspace.</p>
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
  <ModelPicker {form} />
  <TextArea label="Prompt" bind:value={form.prompt} error={form.promptError} disabled={form.sending} />
  {#snippet button()}
    <Button type="submit" resting={!sendable || form.noAgents || form.noWorkspaces} busy={form.sending}>
      {form.sending ? 'Starting…' : 'Start'}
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
</style>
