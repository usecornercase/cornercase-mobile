<script lang="ts">
  import { isTauri } from '@tauri-apps/api/core'
  import * as haptics from '@tauri-apps/plugin-haptics'
  import { onMount, untrack } from 'svelte'
  import {
    commands,
    DEMO_MACHINE,
    events,
    type AgentRow_Serialize as AgentRow,
    type MachineView_Serialize,
    type ScheduledChanged_Serialize as ScheduledChanged,
    type Started_Serialize as Started,
  } from './lib/bindings'
  import type { Images } from './lib/attach.svelte'
  import { backPressed, handled, watchBackButton } from './lib/backButton'
  import { edgeSwipe, RESTING, translated, watchBackSwipe, type Shift } from './lib/backSwipe'
  import { ChangesState } from './lib/changes.svelte'
  import { CloseAgent } from './lib/closeAgent.svelte'
  import { Covers } from './lib/covers.svelte'
  import { Chat, timers, touches, whileShown } from './lib/chat.svelte'
  import { apply, connecting, firstToConnect, onTheBar, pairedName, screen, tells, type Screen } from './lib/connection'
  import { ContextState } from './lib/contextUse.svelte'
  import { DemoExit, zoneOffset } from './lib/demoExit'
  import { FilesState } from './lib/files.svelte'
  import { PullRequestState } from './lib/pullRequest.svelte'
  import { IssuesState, IssueState } from './lib/issues.svelte'
  import type { Found } from './lib/issueSweep'
  import { latestWins } from './lib/join'
  import { dismiss, exit, ready } from './lib/launch'
  import { layout, navOf, splits } from './lib/layout.svelte'
  import { type EntryId, entryOf, menuable, type MenuToggle, menuToggle, pickable } from './lib/menu'
  import { watchMenuKey } from './lib/menuKey'
  import { firstMachine, MenuTip as Tip, TIP } from './lib/menuTip.svelte'
  import { titleOf, type Lookups } from './lib/navigation'
  import { platform } from './lib/platform'
  import { watchPointer } from './lib/pointer'
  import {
    chatOf,
    openedTerminal,
    Router,
    routeFor,
    type Route,
    type StartingIssue,
    type Where,
    type WorkspaceTab,
  } from './lib/router.svelte'
  import type { Asker } from './lib/question.svelte'
  import { openScanner } from './lib/scanner.svelte'
  import { failing } from './lib/scheduled'
  import { Scheduling } from './lib/scheduled.svelte'
  import { RunState } from './lib/scheduledRun.svelte'
  import { Keyboard } from './lib/terminal/keyboard.svelte'
  import { Toasts } from './lib/toasts.svelte'
  import { RecapState } from './lib/recap.svelte'
  import { TodoState } from './lib/todo.svelte'
  import { BotsState } from './lib/bots.svelte'
  import { UsageState } from './lib/usage.svelte'
  import ConnectionBar from './lib/ui/ConnectionBar.svelte'
  import MenuTip from './lib/ui/MenuTip.svelte'
  import { prefersReducedMotion } from './lib/ui/motion'
  import ToastStack from './lib/ui/Toasts.svelte'
  import AddMachine from './routes/AddMachine.svelte'
  import Agent from './routes/agent/Agent.svelte'
  import Board from './routes/board/Board.svelte'
  import Diff from './routes/changes/Diff.svelte'
  import File from './routes/files/File.svelte'
  import Issue from './routes/issues/Issue.svelte'
  import Issues from './routes/issues/Issues.svelte'
  import Machine from './routes/Machine.svelte'
  import MachinePicker from './routes/menu/MachinePicker.svelte'
  import SideMenu from './routes/menu/SideMenu.svelte'
  import NoMachines from './routes/NoMachines.svelte'
  import Run from './routes/scheduled/Run.svelte'
  import Scheduled from './routes/scheduled/Scheduled.svelte'
  import Start from './routes/start/Start.svelte'
  import Terminal from './routes/terminal/Terminal.svelte'
  import Recap from './routes/recap/Recap.svelte'
  import Todo from './routes/todo/Todo.svelte'
  import BotScreens from './routes/bots/BotScreens.svelte'
  import Usage from './routes/usage/Usage.svelte'
  import Workspace from './routes/workspace/Workspace.svelte'

  type Listed = Awaited<ReturnType<typeof commands.machinesList>>

  const idle = screen({ machine: null, connection: { state: 'none' } }, null)

  let current = $state(idle)
  let listed = $state(!isTauri())
  let joinFailed = $state(false)
  let machines = $state<MachineView_Serialize[]>([])
  let barHeight = $state(0)
  let terminalHead = $state(0)
  let launched = $state('')
  let shift = $state<Shift>(RESTING)
  let pull = $state<Shift>(RESTING)
  let menuWidth = $state(0)
  let queued = $state<ScheduledChanged | null>(null)
  const covers = new Covers()
  const tip = new Tip()
  const router = new Router(routeFor(idle, 0))
  const toasts = new Toasts()
  const images: Images = {
    attach: commands.attach,
    attachPasted: commands.attachPasted,
    acceptPastes: commands.acceptPastes,
    paste: commands.pasteAttached,
    unpaste: commands.unpaste,
    discard: commands.discard,
  }
  const asker: Asker = {
    open: commands.questionOpen,
    close: commands.questionClose,
    listen: (heard) => events.questionChanged.listen((event) => heard(event.payload)),
  }

  const route = $derived(router.current)
  const shownMachine = $derived(current.machine)
  const closerOf = (machine: number) =>
    new CloseAgent(commands, (toast) => toasts.push(toast), (panes) => router.closed(machine, panes))
  const closer = $derived(shownMachine === null ? null : closerOf(shownMachine))
  const chatty = $derived(route.name === 'agent' || route.name === 'terminal')
  const opening = $derived(router.opened)
  const pane = $derived(opening?.pane ?? null)
  const owner = $derived(opening?.machine ?? null)
  const chat = $derived(
    pane === null
      ? null
      : new Chat(
          owner,
          pane,
          commands.messages,
          commands.send,
          commands.keys,
          commands.markSeen,
          images,
          haptics,
          timers,
          asker,
        ),
  )
  const context = $derived(chat === null ? null : new ContextState(chat.pane, { read: commands.contextUse }))
  const seen = $derived(chat?.row != null)
  const inView = $derived(chatOf(route) === null ? null : chat)
  const viewed = $derived(openedTerminal(route, current))
  const split = $derived(splits(layout.wide, router.base.name, layout.full && viewed !== undefined))
  const selected = $derived(split && pane !== null && owner === current.machine ? pane : null)
  const rooted = $derived(split && router.below?.name === 'home')
  const steered = $derived(menuable(split, route.name))
  const picking = $derived(pickable(split, route.name))
  const barred = $derived(!split && (steered || chatty || route.name === 'bot'))
  const entry = $derived(entryOf(router.over?.name ?? null))
  const keyboard = new Keyboard(globalThis)
  const toastsBelow = $derived(viewed !== undefined ? terminalHead : barred ? barHeight : 0)
  const editing = $derived(route.name === 'machine' ? machines.find((machine) => machine.id === route.id) : undefined)
  const rescanning = $derived(route.name === 'machine' && route.adding === true)
  const taken = $derived(machines.filter((machine) => machine.id !== editing?.id).map((machine) => machine.name))
  const barMachine = $derived(onTheBar(machines, current.machine))
  const foldable = $derived(split && layout.roomy)
  const nav = $derived(navOf(split, layout.roomy, layout.folded))
  const telling = $derived(split && tells(current.connection, barMachine.demo))
  const glanced = $derived(split ? route : null)
  const starting = $derived(route.name === 'agent' && route.starting === true ? launched : null)
  const entered = $derived(router.workspace)
  const enteredMachine = $derived(entered?.machine ?? null)
  const enteredWorkspace = $derived(entered?.workspace ?? null)
  const enteredBoot = $derived(entered?.boot ?? null)
  const lookups: Lookups = {
    machineName: (id) => machines.find((machine) => machine.id === id)?.name,
    agentRow: (opened) =>
      opened.machine === current.machine ? current.agents?.find((row) => row.pane === opened.pane) : undefined,
    listed: () => current.agents ?? [],
  }
  const backTo = $derived(titleOf(router.below, lookups))
  const edged = $derived(edgeSwipe(platform, route.name, router.below, split))
  const pressed = () => backPressed(platform, router.below, openScanner.scanning, covers.shown !== null)
  const backHandled = $derived(handled(pressed()))
  const changes = $derived(
    enteredMachine === null || enteredWorkspace === null || enteredBoot === null
      ? null
      : new ChangesState(
          enteredMachine,
          enteredWorkspace,
          enteredBoot,
          {
            follow: commands.changesFollow,
            unfollow: commands.changesUnfollow,
            read: commands.changesFile,
            mark: commands.changesViewed,
          },
          (toast) => toasts.push(toast),
        ),
  )

  const files = $derived(
    enteredMachine === null || enteredWorkspace === null || enteredBoot === null
      ? null
      : new FilesState(
          enteredMachine,
          enteredWorkspace,
          enteredBoot,
          {
            list: commands.filesList,
            read: commands.filesRead,
            search: commands.filesSearch,
            stopSearch: commands.filesSearchStop,
          },
          (toast) => toasts.push(toast),
        ),
  )

  const pullRequest = $derived(
    enteredMachine === null || enteredWorkspace === null || enteredBoot === null
      ? null
      : new PullRequestState(
          enteredMachine,
          enteredWorkspace,
          enteredBoot,
          { read: commands.pullRequest },
          (toast) => toasts.push(toast),
        ),
  )

  const listing = $derived(router.latest('issues'))
  const issues = $derived(listing === null ? null : new IssuesState(listing.machine, commands))
  const shown = $derived(router.latest('issue'))
  const issue = $derived(shown === null ? null : new IssueState(shown.machine, shown, commands))
  const usage = $derived(shownMachine === null ? null : new UsageState(shownMachine, commands))
  const scheduled = $derived(queued !== null && queued.machine === current.machine ? queued.entries : null)
  const failed = $derived(failing(scheduled ?? []))
  const scheduling = $derived(shownMachine === null ? null : new Scheduling(commands, (toast) => toasts.push(toast)))
  const showing = $derived(router.latest('scheduled-run'))
  const run = $derived(showing === null ? null : new RunState(showing.machine, showing.id, commands))
  const recap = $derived(shownMachine === null ? null : new RecapState(shownMachine, commands))
  const todo = $derived(
    shownMachine === null ? null : new TodoState(shownMachine, commands, (toast) => toasts.push(toast)),
  )
  const bots = $derived(shownMachine === null ? null : new BotsState(shownMachine, commands))
  const metered = $derived(covers.shown === 'menu' || route.name === 'start')

  $effect(() => {
    const state = todo
    if (state !== null) {
      untrack(() => void state.load())
    }
  })

  $effect(() => {
    const state = bots
    if (state !== null) {
      untrack(() => void state.load())
    }
  })

  $effect(() => {
    const state = usage
    if (state !== null && (metered || glanced !== null) && current.connection.state === 'connected') {
      untrack(() => void state.load('machine'))
    }
  })

  $effect(() => {
    const leaving = exit(() => void dismiss(document.getElementById('launch'), prefersReducedMotion()))
    $effect(() => {
      const isReady = joinFailed || ready(listed, current)
      untrack(() => leaving.when(isReady))
    })
    return () => leaving.stop()
  })

  $effect(() => layout.watch(globalThis))

  $effect(() => keyboard.watch())

  $effect(() => {
    const root = document.documentElement
    root.classList.toggle('split', split)
    root.classList.toggle('sided', nav === 'sidebar')
    return () => root.classList.remove('split', 'sided')
  })

  $effect(() => {
    const root = document.documentElement
    const stop = watchPointer(document, (on) => root.classList.toggle('pointing', on))
    return () => {
      stop()
      root.classList.remove('pointing')
    }
  })

  $effect(() => {
    const { machine, agents } = current
    if (chat !== null) {
      const waiting = starting !== null
      const closing = closer?.closing(chat.pane) ?? false
      untrack(() => chat.see(machine, agents, waiting, closing))
    }
  })

  $effect(() => {
    const { agents } = current
    if (closer !== null && agents !== null) {
      untrack(() => closer.seen(agents))
    }
  })

  $effect(() => {
    if (chat !== null && seen) {
      untrack(() => chat.refresh())
    }
  })

  $effect(() => {
    const opened = chat
    return () => opened?.leave()
  })

  $effect(() => {
    const watched = inView
    if (watched !== null) {
      return untrack(() => whileShown(document, () => watched.watchDone()))
    }
  })

  $effect(() => {
    const state = changes
    if (state === null) {
      return
    }
    const listening = events.changesChanged.listen((event) => state.see(event.payload))
    listening.then(() => state.start()).catch(toasts.failed)
    return () => {
      state.stop()
      listening.then((unlisten) => unlisten()).catch(toasts.failed)
    }
  })

  $effect(() => {
    const state = files
    if (state === null) {
      return
    }
    return () => state.stop()
  })

  const treeShown = $derived(route.name === 'workspace' && route.tab === 'files')

  $effect(() => {
    const state = files
    if (state !== null && treeShown) {
      untrack(() => void state.refresh())
    }
  })

  $effect(() => {
    const state = pullRequest
    if (state === null) {
      return
    }
    return () => state.stop()
  })

  const pullShown = $derived(route.name === 'workspace' && route.tab === 'pr')

  $effect(() => {
    const state = pullRequest
    if (state !== null && pullShown) {
      untrack(() => void state.refresh())
    }
  })

  $effect(() => {
    if (scheduled !== null && scheduling !== null) {
      untrack(() => scheduling.seen())
    }
  })

  const kept = (state: IssuesState | IssueState | RunState | null) => {
    if (state === null) {
      return
    }
    untrack(() => void state.load())
    return () => state.stop()
  }

  $effect(() => kept(issues))

  $effect(() => kept(issue))

  $effect(() => kept(run))

  $effect(() => {
    const connected = current.connection.state === 'connected'
    const watched = [issues, issue]
    untrack(() => watched.forEach((state) => void state?.see(connected)))
  })

  const show = (next: Screen) => {
    current = next
    router.setBase(routeFor(next, machines.length))
  }

  const side = (next: Route) => (split ? router.settle(next) : router.go(next))

  const agentOf = (pane: number): Route => ({ name: 'agent', machine: current.machine, pane })

  const open = (pane: number) => router.go(agentOf(pane))

  const choose = (pane: number) => side(agentOf(pane))

  const terminal = (row: AgentRow) => {
    if (current.machine !== null) {
      router.go({ name: 'terminal', machine: current.machine, row })
    }
  }

  const enter = (workspace: number, title: string, boot: string, tab: WorkspaceTab = 'changes') => {
    if (current.machine !== null) {
      router.go({ name: 'workspace', machine: current.machine, workspace, boot, title, tab })
    }
  }

  const pickEntry = (id: EntryId) => {
    covers.shut()
    if (id === 'agents' ? entry === 'agents' : route.name === id) {
      return
    }
    if (id === 'agents') {
      router.root()
    } else {
      router.settle({ name: id })
    }
  }

  const change = (path: string) => {
    if (changes !== null) {
      void changes.open(path)
      const { machine, workspace, boot } = changes
      router.go({ name: 'change', machine, workspace, boot, path })
    }
  }

  const read = (path: string) => {
    if (files !== null) {
      void files.open(path)
      const { machine, workspace, boot } = files
      router.go({ name: 'file', machine, workspace, boot, path })
    }
  }

  const goBack = () => {
    const top = router.current.name
    if (top === 'change') {
      changes?.closeDiff()
    }
    if (top === 'file') {
      files?.closeFile()
    }
    router.back()
  }

  $effect(() => {
    if (!steered || (foldable && covers.shown === 'menu')) {
      untrack(() => covers.shut())
    }
  })

  const toggles: Record<MenuToggle, () => void> = {
    none: () => {},
    fold: () => layout.toggleFolded(),
    open: () => covers.menu(),
    shut: () => covers.shut(),
  }

  const toggleMenu = () => toggles[menuToggle(steered, foldable, covers.shown)]()

  $effect(() => watchMenuKey(document, toggleMenu))

  $effect(() => {
    const onBoard = route.name === 'home' && covers.shown === null && !split
    untrack(() => tip.see(onBoard))
  })

  $effect(() => {
    if (edged === 'none') {
      return
    }
    const menu = edged === 'menu'
    return watchBackSwipe(document, {
      enabled: () => !document.documentElement.classList.contains('scanning') && covers.shown === null,
      width: () => (menu ? menuWidth : innerWidth),
      reduced: prefersReducedMotion,
      onshift: (next) => (menu ? (pull = next) : (shift = next)),
      onback: menu ? () => covers.menu() : goBack,
    })
  })

  $effect(() => {
    if (!backHandled) {
      return
    }
    return watchBackButton({
      pressed,
      onback: goBack,
      onscan: () => void openScanner.stop(),
      oncover: () => covers.shut(),
      failed: toasts.failed,
    })
  })

  const start = () => {
    if (current.machine !== null) {
      side({ name: 'start', machine: current.machine })
    }
  }

  const startFromIssue = () => {
    if (current.machine !== null) {
      side({ name: 'issues', machine: current.machine })
    }
  }

  const startIn = (workspace: number) => {
    if (current.machine !== null) {
      router.go({ name: 'start', machine: current.machine, workspace })
    }
  }

  const scheduledLater = () => {
    if (router.current.name === 'start') {
      router.settle({ name: 'scheduled' })
    } else {
      toasts.push({ level: 'info', message: 'Scheduled' })
    }
  }

  const started = (placed: Started, agent: string) => {
    const at = router.current
    if (at.name === 'start') {
      launched = agent
      router.settle({ name: 'agent', machine: at.machine, pane: placed.pane, starting: true })
    } else {
      toasts.push({ level: 'info', message: `${agent} started` })
    }
    if (placed.warning !== null) {
      toasts.push({ level: 'info', message: placed.warning })
    }
  }

  const listIssues = () => {
    const at = router.current
    if (at.name === 'start') {
      router.go({ name: 'issues', machine: at.machine })
    }
  }

  const openIssue = (row: Found) => {
    if (issues !== null && issues.boot !== null) {
      const { project, repository, key, source } = row
      router.go({ name: 'issue', machine: issues.machine, project, repository, key, source, boot: issues.boot })
    }
  }

  const whereOf = (shown: Extract<Route, { name: 'issue' }>): Where =>
    issues?.whereOf(shown, router.latest('start')?.workspace) ?? { project: null, places: [] }

  const startWith = (prompt: string) => {
    if (current.machine !== null) {
      router.go({ name: 'start', machine: current.machine, prompt })
    }
  }

  const startOn = (starting: StartingIssue) => {
    if (issue !== null) {
      router.go({ name: 'start', machine: issue.machine, issue: starting })
    }
  }

  const remember = (listed: Listed) => {
    if (listed.status === 'error') {
      toasts.failed(listed.error)
      return { machines: [], active: null }
    }
    machines = listed.data.machines
    return listed.data
  }

  const reload = () => commands.machinesList().then(remember).catch(toasts.failed)

  const removed = async () => {
    router.back()
    await reload()
    router.setBase(routeFor(current, machines.length))
  }

  const join = latestWins(async (machine: number) => {
    show(connecting(machine))
    const connected = await commands.connect(machine)
    if (connected.status === 'error') {
      joinFailed = true
      toasts.failed(connected.error)
    }
  })

  const load = async () => {
    const [list, state, agents, entries] = await Promise.all([
      commands.machinesList(),
      commands.connectionState(),
      commands.agents(),
      commands.scheduled(),
    ])
    if (state.machine !== null) {
      queued = { machine: state.machine, entries }
    }
    const known = remember(list)
    const first = firstToConnect(known, state)
    show(first === null ? screen(state, agents) : connecting(first))
    listed = true
    if (first !== null) {
      await join(first)
    }
  }

  const tryDemo = async () => {
    show(connecting(DEMO_MACHINE))
    router.root()
    await commands.demoStart(zoneOffset(new Date()))
    await reload()
  }

  const demoExit = new DemoExit(commands, { root: () => router.root(), load, reload, failed: toasts.failed })

  const pick = (machine: number) => demoExit.switched(current.machine, join(machine))

  const added = (machine: number) => {
    const from = current.machine
    const first = firstMachine(machines)
    show(connecting(machine))
    tip.offer(first)
    Promise.all([commands.machinesList().then(remember), demoExit.switched(from, join(machine))]).catch(toasts.failed)
  }

  const openRun = (machine: number, id: number, label: string) => router.go({ name: 'scheduled-run', machine, id, label })

  const goFromCover = (next: Route) => {
    covers.shut()
    side(next)
  }

  const pickFromCover = (machine: number) => {
    covers.shut()
    void pick(machine).catch(toasts.failed)
  }

  const demoFromCover = () => {
    covers.shut()
    void tryDemo().catch(toasts.failed)
  }

  onMount(() => {
    if (!isTauri()) {
      return
    }
    const listening = [
      events.connectionChanged.listen((event) => show(apply(current, event.payload))),
      events.agentsChanged.listen((event) => show(apply(current, event.payload))),
      events.scheduledChanged.listen((event) => (queued = event.payload)),
      events.paneStatusChanged.listen((event) => {
        if (chat !== null && touches(event.payload, chat.machine, chat.pane)) {
          void chat.refresh()
        }
        if (event.payload.pane === null) {
          bots?.reopened(event.payload.machine)
        }
      }),
      events.lastMessageChanged.listen((event) => {
        if (chat !== null && touches(event.payload, chat.machine, chat.pane)) {
          chat.heardMessage()
        }
      }),
      events.todosChanged.listen((event) => todo?.see(event.payload)),
      events.botsChanged.listen((event) => bots?.see(event.payload)),
      events.botHeard.listen((event) => bots?.hear(event.payload)),
      events.toast.listen((event) => toasts.push(event.payload)),
    ]
    Promise.all(listening).then(load).catch(toasts.failed).finally(() => (listed = true))
    return () => listening.forEach((stop) => stop.then((unlisten) => unlisten()))
  })
</script>

{#snippet bar()}
  <ConnectionBar
    connection={current.connection}
    machineName={barMachine.name}
    demo={barMachine.demo}
    bind:height={barHeight}
    menuOpen={covers.shown === 'menu'}
    onmenu={steered && !split ? () => covers.menu() : undefined}
    onpick={picking ? (from) => covers.picker(from) : undefined}
    onleave={() => void demoExit.leave().catch(toasts.failed)}
  />
  {#if tip.shown}
    <MenuTip text={TIP} below={barHeight} ondismiss={() => tip.dismiss()} />
  {/if}
{/snippet}

{#snippet board()}
  <Board
    machine={current.machine}
    agents={current.agents}
    connection={current.connection}
    {closer}
    {selected}
    below={!split || telling ? barHeight : 0}
    {failed}
    paired={pairedName(barMachine)}
    onopen={choose}
    onstart={start}
    onissues={startFromIssue}
    onmachines={() => covers.picker()}
    onscheduled={() => router.settle({ name: 'scheduled' })}
    press={commands.keys}
    onfailed={(message) => toasts.push({ level: 'error', message })}
  />
{/snippet}

<main>
  {#if listed}
    {#if steered}
      <SideMenu
        {nav}
        open={covers.shown === 'menu'}
        {pull}
        popup={!foldable}
        bind:width={menuWidth}
        machineName={barMachine.name}
        demo={barMachine.demo}
        connection={current.connection}
        agents={current.agents}
        todos={todo?.pending.length ?? 0}
        unread={bots?.unread ?? 0}
        current={entry}
        failed={failed.length}
        {usage}
        onclose={() => covers.shut()}
        ontoggle={toggleMenu}
        onmachines={(from) => covers.picker(from)}
        onentry={pickEntry}
        onall={() => goFromCover({ name: 'usage' })}
      />
    {/if}
    {#if split}
      <aside
        class="side"
        style:top={keyboard.covered ? `${keyboard.offset}px` : undefined}
        style:height={keyboard.covered ? `${keyboard.height}px` : undefined}
      >
        {#if telling}
          {@render bar()}
        {/if}
        {@render board()}
      </aside>
    {/if}
    {#if viewed !== undefined}
      <Terminal
        machine={viewed.machine}
        row={viewed.row}
        {backTo}
        {shift}
        onback={goBack}
        onfailed={toasts.failed}
        bind:height={terminalHead}
      />
    {:else}
      {#if barred}
        {@render bar()}
      {/if}
      <div class="page" class:sliding={shift.x > 0} class:settling={shift.eased} style:transform={translated(shift)}>
        {#if route.name === 'home'}
          {#if !split}
            {@render board()}
          {:else if (current.agents?.length ?? 0) > 0}
            <p class="unchosen">Choose an agent</p>
          {/if}
        {:else if chatty}
          {#if chat !== null && context !== null}
            <Agent
              {chat}
              {context}
              agents={current.agents}
              connection={current.connection}
              {closer}
              {backTo}
              below={split ? 0 : barHeight}
              topmost={split}
              {rooted}
              {starting}
              onback={goBack}
              onopen={open}
              onfailed={(message) => toasts.push({ level: 'error', message })}
              ontoast={(toast) => toasts.push(toast)}
              onterminal={terminal}
              onworkspace={enter}
              onstart={startIn}
            />
          {/if}
        {:else if route.name === 'workspace'}
          {#if changes !== null && files !== null && pullRequest !== null}
            <Workspace
              title={route.title}
              tab={route.tab}
              {changes}
              {files}
              pull={pullRequest}
              {backTo}
              onback={goBack}
              ontab={(tab) => router.retab(tab)}
              onchange={change}
              onfile={read}
            />
          {/if}
        {:else if route.name === 'change'}
          {#if changes !== null}
            <Diff path={route.path} {changes} {backTo} onback={goBack} onfile={read} />
          {/if}
        {:else if route.name === 'file'}
          {#if files !== null}
            <File path={route.path} {files} {backTo} onback={goBack} />
          {/if}
        {:else if route.name === 'start'}
          <Start
            connection={current.connection}
            issue={route.issue}
            workspace={route.workspace}
            prompt={route.prompt}
            {backTo}
            onback={goBack}
            onstarted={started}
            onscheduled={scheduledLater}
            onissues={listIssues}
            {usage}
          />
        {:else if route.name === 'issues'}
          {#if issues !== null}
            <Issues {issues} {backTo} onback={goBack} onopen={openIssue} />
          {/if}
        {:else if route.name === 'issue'}
          {#if issue !== null}
            <Issue {issue} where={whereOf(route)} {backTo} onback={goBack} onstart={startOn} />
          {/if}
        {:else if route.name === 'usage'}
          {#if usage !== null}
            <Usage
              {usage}
              machineName={barMachine.name}
              connected={current.connection.state === 'connected'}
              {backTo}
              onback={goBack}
            />
          {/if}
        {:else if route.name === 'recap'}
          {#if recap !== null}
            <Recap
              {recap}
              agents={current.agents}
              machineName={barMachine.name}
              connected={current.connection.state === 'connected'}
              below={split ? 0 : barHeight}
              onagent={open}
              onpull={(workspace, title, boot) => enter(workspace, title, boot, 'pr')}
            />
          {/if}
        {:else if route.name === 'scheduled'}
          {#if current.machine !== null}
            {@const machine = current.machine}
            <Scheduled
              entries={scheduled}
              agents={current.agents}
              connection={current.connection}
              {scheduling}
              below={split ? 0 : barHeight}
              onopen={open}
              onrun={(entry) => openRun(machine, entry.id, entry.label)}
            />
          {/if}
        {:else if route.name === 'scheduled-run'}
          {#if run !== null}
            <Run {run} title={route.label} {backTo} onback={goBack} />
          {/if}
        {:else if route.name === 'todo'}
          {#if todo !== null}
            <Todo
              {todo}
              connected={current.connection.state === 'connected'}
              below={split ? 0 : barHeight}
              onstart={startWith}
            />
          {/if}
        {:else if route.name === 'add-machine'}
          <AddMachine
            taken={machines.map((machine) => machine.name)}
            {backTo}
            onback={goBack}
            onadded={(machine) => {
              router.root()
              added(machine)
            }}
            onrouted={() => {
              router.root()
              void reload()
            }}
          />
        {:else if route.name === 'bots' || route.name === 'bot'}
          {#if bots !== null}
            <BotScreens
              {route}
              {bots}
              connected={current.connection.state === 'connected'}
              {backTo}
              below={split ? 0 : barHeight}
              topmost={split}
              onback={goBack}
              onopen={(bot) => router.go({ name: 'bot', bot })}
              onfailed={(message) => toasts.push({ level: 'error', message })}
              ontoast={(toast) => toasts.push(toast)}
            />
          {/if}
        {:else if editing !== undefined}
          <Machine
            machine={editing}
            {taken}
            connection={editing.id === current.machine ? current.connection : null}
            {backTo}
            onback={goBack}
            onchanged={reload}
            onremoved={() => demoExit.removed(editing.demo, removed)}
            adding={rescanning}
          />
        {:else}
          <NoMachines onadded={added} ondemo={() => void tryDemo().catch(toasts.failed)} />
        {/if}
      </div>
    {/if}
    {#if covers.shown === 'picker'}
      <MachinePicker
        {machines}
        active={current.machine}
        connection={current.connection}
        anchor={covers.anchor}
        oncancel={() => covers.shut()}
        onopened={reload}
        onpick={pickFromCover}
        onedit={(machine) => goFromCover({ name: 'machine', id: machine })}
        onrescan={(machine) => goFromCover({ name: 'machine', id: machine, adding: true })}
        onadd={() => goFromCover({ name: 'add-machine' })}
        ondemo={demoFromCover}
      />
    {/if}
  {/if}
  <ToastStack
    items={toasts.items}
    ondismiss={(id) => toasts.dismiss(id)}
    onhold={(id) => toasts.hold(id)}
    onrelease={(id) => toasts.release(id)}
    below={toastsBelow}
  />
</main>

<style>
  .side {
    position: fixed;
    top: 0;
    bottom: 0;
    left: var(--nav);
    z-index: 2;
    box-sizing: border-box;
    width: var(--side);
    padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
    overflow-y: auto;
    overscroll-behavior: contain;
    border-right: 1px solid var(--border);
  }

  .page {
    margin-left: var(--pane-left);
  }

  .unchosen {
    margin: 40vh 0 0;
    color: var(--muted);
    text-align: center;
  }
</style>
