<script lang="ts">
  import { untrack } from 'svelte'
  import type { AgentRow_Serialize as AgentRow, ConnectionView_Serialize, Toast } from '../../lib/bindings'
  import { label } from '../../lib/board'
  import { whileShown, type Chat } from '../../lib/chat.svelte'
  import type { CloseAgent } from '../../lib/closeAgent.svelte'
  import { contextLine } from '../../lib/contextUse'
  import type { ContextState } from '../../lib/contextUse.svelte'
  import type { WorkspaceTab } from '../../lib/router.svelte'
  import CloseConfirm from '../../lib/ui/CloseConfirm.svelte'
  import Mark from '../../lib/ui/Mark.svelte'
  import NavBar from '../../lib/ui/NavBar.svelte'
  import Spinner from '../../lib/ui/Spinner.svelte'
  import AgentLine from './AgentLine.svelte'
  import ChatHeader from './ChatHeader.svelte'
  import ChatPane from './ChatPane.svelte'
  import Composer from './Composer.svelte'
  import ContextSheet from './ContextSheet.svelte'
  import Subagents from './Subagents.svelte'
  import Thread from './Thread.svelte'

  const TICK_MS = 15_000

  let {
    chat,
    context,
    agents,
    connection,
    closer,
    backTo,
    below = 0,
    topmost = false,
    rooted = false,
    starting = null,
    onback,
    onopen,
    onfailed,
    ontoast,
    onterminal,
    onworkspace,
    onstart,
  }: {
    chat: Chat
    context: ContextState
    agents: AgentRow[] | null
    connection: ConnectionView_Serialize
    closer: CloseAgent | null
    backTo: string | null
    below?: number
    topmost?: boolean
    rooted?: boolean
    starting?: string | null
    onback: () => void
    onopen: (pane: number) => void
    onfailed: (reason: string) => void
    ontoast: (toast: Toast) => void
    onterminal: (row: AgentRow) => void
    onworkspace: (workspace: number, title: string, boot: string, tab?: WorkspaceTab) => void
    onstart: (workspace: number) => void
  } = $props()

  let now = $state(untrack(() => chat.now()))

  $effect(() => {
    const told = chat
    const timer = setInterval(() => (now = told.now()), TICK_MS)
    return () => clearInterval(timer)
  })

  $effect(() => {
    const followed = chat
    return untrack(() => whileShown(document, () => followed.follow()))
  })

  $effect(() => {
    const asked = chat
    return untrack(() => whileShown(document, () => asked.watchQuestion()))
  })

  const row = $derived(chat.row)
  const line = $derived(row === null ? null : contextLine(row))

  const asking = $derived(row === null ? null : (closer?.confirmingFor(row.pane, 'agent') ?? null))

  const closable = $derived(row !== null && connection.state === 'connected' && closer?.offered(row) === true)

  let anchor = $state<HTMLElement | null>(null)
  let filling = $state<ContextState | null>(null)
  let gauge = $state<HTMLElement | null>(null)
  let bar = $state<HTMLElement | null>(null)
  let foot = $state<HTMLElement | null>(null)
  let thread = $state<Thread>()

  const ask = (from: HTMLElement | null) => {
    if (row !== null && closable) {
      anchor = from
      void closer?.ask(row, 'agent')
    }
  }

  const measure = (from: HTMLElement) => {
    if (row !== null) {
      filling = context
      gauge = from
      void context.ask(row.boot)
    }
  }
</script>

<ChatPane {below} {topmost}>
  {#snippet children(seen, drop, typing)}
    {#if chat.gone}
      <NavBar {backTo} {onback} {below} {topmost} {rooted} measure="column" />
      <p class="gone">This agent is no longer running.</p>
    {:else if row === null}
      <NavBar {backTo} {onback} {below} {topmost} {rooted} measure="column" />
      {#if starting !== null}
        <p class="starting"><Spinner />Starting {starting}…</p>
      {:else}
        <div class="waiting">
          <Mark unit={5} pulsing={connection.state === 'connecting'} />
        </div>
      {/if}
    {:else}
      <ChatHeader
        bind:bar
        {row}
        agents={agents ?? []}
        {backTo}
        {below}
        {topmost}
        {rooted}
        boxed={seen !== null}
        sendable={connection.state === 'connected'}
        {closable}
        progress={closer?.progress(row.pane) ?? null}
        {onback}
        {onterminal}
        {onworkspace}
        {onstart}
        onclose={ask}
        oncontext={measure}
      />
      {#key row.pane}
        <Subagents {row} agents={agents ?? []} {onopen} />
      {/key}
      <Thread bind:this={thread} {chat} {now} boxed={seen !== null} brimmed={line !== null} {drop} {bar} {foot}>
        {#snippet tail()}
          <AgentLine {chat} {now} />
        {/snippet}
      </Thread>
      <Composer
        bind:foot
        {chat}
        agent={row.agent}
        {below}
        {seen}
        {drop}
        {typing}
        {line}
        oncontext={measure}
        {onfailed}
        {ontoast}
        onnews={() => thread?.toNew()}
      />
      {#if asking !== null}
        {@const pane = row.pane}
        {@const named = label(row, agents ?? [])}
        <CloseConfirm
          plan={asking.plan}
          label={named}
          {anchor}
          oncancel={() => closer?.cancel(pane)}
          onconfirm={() => void closer?.confirm(pane, named)}
        />
      {/if}
      {#if filling === context}
        {@const boot = row.boot}
        <ContextSheet
          {context}
          {now}
          anchor={gauge}
          oncancel={() => (filling = null)}
          onagain={() => void context.ask(boot)}
        />
      {/if}
    {/if}
  {/snippet}
</ChatPane>

<style>
  .waiting {
    display: flex;
    justify-content: center;
    padding-top: 28px;
  }

  .gone {
    margin: 0;
    color: var(--muted);
  }

  .starting {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--muted);
  }
</style>
