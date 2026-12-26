import { render } from 'svelte/server'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { describe, expect, it, vi } from 'vitest'
import App from './App.svelte'
import appSource from './App.svelte?raw'
import noMachinesSource from './routes/NoMachines.svelte?raw'

vi.mock('@tauri-apps/api/core', async (actual) => ({ ...(await actual<object>()), invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', async (actual) => ({ ...(await actual<object>()), listen: vi.fn() }))

describe('App', () => {
  const body = render(App).body.replaceAll('<!---->', '')

  it('opens on the screen with no machines, under the brand', () => {
    expect(body).toMatch(
      /<h1 class="name svelte-[\w-]+"><span class="wordmark svelte-[\w-]+" style="font-size: 22px;">cornercase<\/span><\/h1>/,
    )
    expect(body).toContain('--unit: 5px;')
    expect(body).toMatch(/<h2 class="heading svelte-[\w-]+">Pair your computer<\/h2>/)
  })

  it('says what the app is and how to pair a computer', () => {
    expect(body).toContain('Follow, answer and start your agents from your phone.')
    expect(body).toContain('Settings › Remote › Phone app')
  })

  it('offers scanning the code, ready to be pressed', () => {
    expect(body).toMatch(/<button class="button primary svelte-[\w-]+" type="button">(?:<!--[^>]*-->| )*<svg[^]*?<\/svg> Scan the code/)
  })

  it('draws no connection bar and so no menu on the screen with no machines', () => {
    expect(body).not.toContain('class="bar')
    expect(body).not.toContain('aria-label="Menu"')
  })

  it('neither calls nor listens to Tauri while rendering on the server', () => {
    expect(render(App).body).toContain('Pair your computer')
    expect(invoke).not.toHaveBeenCalled()
    expect(listen).not.toHaveBeenCalled()
  })

  it('shows the empty toast stack but no connection bar while there is no machine', () => {
    expect(body).toMatch(/<div class="toasts svelte-[\w-]+" aria-live="polite" style="--below: 0px;"><!--\[--><!--\]--><\/div>/)
    expect(body).not.toContain('role="status"')
    expect(body).not.toContain('class="board')
  })

  it('brings the card in with the shared motion', () => {
    expect(noMachinesSource).toMatch(/class="card"[^>]*\sin:riseIn[\s>]/)
    expect(noMachinesSource).toMatch(/class="card"[^>]*\sout:fadeOut[\s>]/)
  })
})

describe('App in Tauri, before the machines are listed', () => {
  it('mounts no screen, only the toast stack, so the launch layer covers no empty screen', () => {
    vi.stubGlobal('isTauri', true)
    const body = render(App).body.replace(/<!--[^>]*-->/g, '')
    vi.unstubAllGlobals()
    expect(body).toMatch(/^<main> <div class="toasts svelte-[\w-]+" aria-live="polite" style="--below: 0px;"><\/div><\/main>$/)
    expect(invoke).not.toHaveBeenCalled()
    expect(listen).not.toHaveBeenCalled()
  })
})

describe('App wiring', () => {
  const source = appSource.replace(/\s+/g, ' ')

  it('takes the base route from the screen on every change, without leaving an open agent once the machine is gone', () => {
    expect(source).toContain('const router = new Router(routeFor(idle, 0))')
    expect(source).toContain(
      'const show = (next: Screen) => { current = next router.setBase(routeFor(next, machines.length)) }',
    )
    expect(source.match(/ current = (?!\$state)/g)).toHaveLength(1)
  })

  it('connects to the last machine asked for, and a refused connect becomes an error toast', () => {
    expect(source).toContain(
      "const join = latestWins(async (machine: number) => { show(connecting(machine)) const connected = await commands.connect(machine) if (connected.status === 'error') { joinFailed = true toasts.failed(connected.error) } })",
    )
  })

  it('goes home with a new machine, reloads the machines for its name and connects to it, leaving the demo out of the list', () => {
    expect(source).toContain(
      'const added = (machine: number) => { const from = current.machine const first = firstMachine(machines) show(connecting(machine)) tip.offer(first) Promise.all([commands.machinesList().then(remember), demoExit.switched(from, join(machine))]).catch(toasts.failed) }',
    )
    expect(source).toContain('const barMachine = $derived(onTheBar(machines, current.machine))')
  })

  it('offers the tip of the menu for the first machine, and ends it off the board, under a cover or in two panes', () => {
    expect(source).toContain('const tip = new Tip()')
    expect(source).toContain(
      "$effect(() => { const onBoard = route.name === 'home' && covers.shown === null && !split untrack(() => tip.see(onBoard)) })",
    )
  })

  it('opens the issues of the machine from the empty board, beside Start', () => {
    expect(source).toContain(
      "const startFromIssue = () => { if (current.machine !== null) { side({ name: 'issues', machine: current.machine }) } }",
    )
  })

  it('reads the machines before the first screen, so saved machines never show the empty screen', () => {
    expect(source).toContain('let listed = $state(!isTauri())')
    expect(source).toContain('<main> {#if listed} {#if steered} <SideMenu')
    expect(source).toContain('</aside> {/if} {#if viewed !== undefined}')
    expect(source).toContain('{/if} {/if} <ToastStack')
    expect(source.match(/listed = true/g)).toHaveLength(2)
  })

  it('shows the machine it connects to before calling the list read, so the layer never leaves on a screen without it', () => {
    expect(source).toContain(
      'const known = remember(list) const first = firstToConnect(known, state) show(first === null ? screen(state, agents) : connecting(first)) listed = true if (first !== null) { await join(first) } }',
    )
  })

  it('calls the list read however the load ends, so a failed load still leaves the screens and the toast', () => {
    expect(source).toContain('Promise.all(listening).then(load).catch(toasts.failed).finally(() => (listed = true))')
  })

  it('takes the launch layer away once ready or after the cap, with the shared fade, and stops the cap on unmount', () => {
    expect(source).toContain(
      "$effect(() => { const leaving = exit(() => void dismiss(document.getElementById('launch'), prefersReducedMotion())) $effect(() => { const isReady = joinFailed || ready(listed, current) untrack(() => leaving.when(isReady)) }) return () => leaving.stop() })",
    )
    expect(source.match(/exit\(/g)).toHaveLength(1)
    expect(source.match(/[^.]dismiss\(/g)).toHaveLength(1)
  })

  it('takes the launch layer away when the connect call fails, so its error toast does not wait under it', () => {
    expect(source).toContain("if (connected.status === 'error') { joinFailed = true toasts.failed(connected.error) }")
    expect(source.match(/joinFailed = true/g)).toHaveLength(1)
  })

  it('turns a failed machine list into an error toast and connects to nothing then', () => {
    expect(source).toContain("if (listed.status === 'error') { toasts.failed(listed.error) return { machines: [], active: null } }")
    expect(source).toContain(
      'const known = remember(list) const first = firstToConnect(known, state) show(first === null ? screen(state, agents)',
    )
  })

  it('opens Add machine from the picker, and lands on the board once a machine or a route is added', () => {
    expect(source).toContain(
      "{:else if route.name === 'add-machine'} <AddMachine taken={machines.map((machine) => machine.name)} {backTo} onback={goBack} onadded={(machine) => { router.root() added(machine) }} onrouted={() => { router.root() void reload() }} />",
    )
    expect(source).not.toMatch(/routes\/Machines\.svelte/)
  })

  it('opens the picker over the board with the list, the active machine and its connection, shutting it before each action', () => {
    expect(source).toContain(
      "{#if covers.shown === 'picker'} <MachinePicker {machines} active={current.machine} connection={current.connection} anchor={covers.anchor} oncancel={() => covers.shut()} onopened={reload} onpick={pickFromCover} onedit={(machine) => goFromCover({ name: 'machine', id: machine })} onrescan={(machine) => goFromCover({ name: 'machine', id: machine, adding: true })} onadd={() => goFromCover({ name: 'add-machine' })} ondemo={demoFromCover} /> {/if}",
    )
    expect(source).toContain('const goFromCover = (next: Route) => { covers.shut() side(next) }')
    expect(source).toContain('const pickFromCover = (machine: number) => { covers.shut() void pick(machine).catch(toasts.failed) }')
    expect(source).toContain('const demoFromCover = () => { covers.shut() void tryDemo().catch(toasts.failed) }')
  })

  it('keeps the side menu mounted while the menu may open, first in the tab order and out of the screens that slide, with the menu of the shown machine', () => {
    expect(source).toContain(
      "{#if listed} {#if steered} <SideMenu {nav} open={covers.shown === 'menu'} {pull} popup={!foldable} bind:width={menuWidth} machineName={barMachine.name} demo={barMachine.demo} connection={current.connection} agents={current.agents} todos={todo?.pending.length ?? 0} unread={bots?.unread ?? 0} current={entry} failed={failed.length} {usage} onclose={() => covers.shut()} ontoggle={toggleMenu} onmachines={(from) => covers.picker(from)} onentry={pickEntry} onall={() => goFromCover({ name: 'usage' })} /> {/if} {#if split}",
    )
    expect(source).not.toMatch(/<Drawer|<Menu |<UsageFooter/)
    expect(source).toContain('const steered = $derived(menuable(split, route.name))')
    expect(source).toContain('const covers = new Covers()')
  })

  it('marks the entry of the screen over the board and settles a chosen entry over it, or goes back to the board, unless that screen already shows', () => {
    expect(source).toContain('const entry = $derived(entryOf(router.over?.name ?? null))')
    expect(source).toContain(
      "const pickEntry = (id: EntryId) => { covers.shut() if (id === 'agents' ? entry === 'agents' : route.name === id) { return } if (id === 'agents') { router.root() } else { router.settle({ name: id }) } }",
    )
  })

  it('keeps one recap state for the shown machine', () => {
    expect(source).toContain(
      'const recap = $derived(shownMachine === null ? null : new RecapState(shownMachine, commands))',
    )
  })

  it('keeps one context state for each chat, asking nothing until its chip is tapped', () => {
    expect(source).toContain(
      'const context = $derived(chat === null ? null : new ContextState(chat.pane, { read: commands.contextUse }))',
    )
  })

  it('shows the recap of the shown machine under the bar, opening an agent or the pull request tab of a workspace over it', () => {
    expect(source).toContain(
      "{:else if route.name === 'recap'} {#if recap !== null} <Recap {recap} agents={current.agents} machineName={barMachine.name} connected={current.connection.state === 'connected'} below={split ? 0 : barHeight} onagent={open} onpull={(workspace, title, boot) => enter(workspace, title, boot, 'pr')} /> {/if} {:else if route.name === 'scheduled'}",
    )
  })

  it('keeps one TODO state for the shown machine, loaded when it is made and fed by the todos-changed event', () => {
    expect(source).toContain(
      'const todo = $derived( shownMachine === null ? null : new TodoState(shownMachine, commands, (toast) => toasts.push(toast)), )',
    )
    expect(source).toContain('$effect(() => { const state = todo if (state !== null) { untrack(() => void state.load()) } })')
    expect(source).toContain('events.todosChanged.listen((event) => todo?.see(event.payload)),')
  })

  it('shows the TODO list of the shown machine under the bar, opening Start over it with an item as the prompt', () => {
    expect(source).toContain(
      "{:else if route.name === 'todo'} {#if todo !== null} <Todo {todo} connected={current.connection.state === 'connected'} below={split ? 0 : barHeight} onstart={startWith} /> {/if} {:else if route.name === 'add-machine'}",
    )
    expect(source).toContain(
      "const startWith = (prompt: string) => { if (current.machine !== null) { router.go({ name: 'start', machine: current.machine, prompt }) } }",
    )
  })

  it('keeps one bots state for the shown machine, loaded when it is made and fed by its two events', () => {
    expect(source).toContain('const bots = $derived(shownMachine === null ? null : new BotsState(shownMachine, commands))')
    expect(source).toContain('$effect(() => { const state = bots if (state !== null) { untrack(() => void state.load()) } })')
    expect(source).toContain('events.botsChanged.listen((event) => bots?.see(event.payload)),')
    expect(source).toContain('events.botHeard.listen((event) => bots?.hear(event.payload)),')
    expect(source).toContain('if (event.payload.pane === null) { bots?.reopened(event.payload.machine) }')
  })

  it('shows the bots of the shown machine under the bar, and opens the chat of the one tapped over it', () => {
    expect(source).toContain(
      "{:else if route.name === 'bots' || route.name === 'bot'} {#if bots !== null} <BotScreens {route} {bots} connected={current.connection.state === 'connected'} {backTo} below={split ? 0 : barHeight} topmost={split} onback={goBack} onopen={(bot) => router.go({ name: 'bot', bot })} onfailed={(message) => toasts.push({ level: 'error', message })} ontoast={(toast) => toasts.push(toast)} /> {/if} {:else if editing !== undefined}",
    )
  })

  it('shuts any cover when the screen has no menu any more, as after leaving two panes over a detail, and the drawer when the sidebar takes its place', () => {
    expect(source).toContain(
      "$effect(() => { if (!steered || (foldable && covers.shown === 'menu')) { untrack(() => covers.shut()) } })",
    )
  })

  it('folds the sidebar, or opens and shuts the drawer, from the column\'s button and from Control, Command and S', () => {
    expect(source).toContain(
      'const toggles: Record<MenuToggle, () => void> = { none: () => {}, fold: () => layout.toggleFolded(), open: () => covers.menu(), shut: () => covers.shut(), }',
    )
    expect(source).toContain('const toggleMenu = () => toggles[menuToggle(steered, foldable, covers.shown)]()')
    expect(source).toContain('$effect(() => watchMenuKey(document, toggleMenu))')
  })

  it('draws the menu as a sidebar or a rail in two panes, the sidebar only where it fits, and the bar over the board only while it tells something', () => {
    expect(source).toContain('const foldable = $derived(split && layout.roomy)')
    expect(source).toContain('const nav = $derived(navOf(split, layout.roomy, layout.folded))')
    expect(source).toContain('const telling = $derived(split && tells(current.connection, barMachine.demo))')
  })

  it('edits the machine asked for, against the names of the others, and reloads the machines after each change', () => {
    expect(source).toContain(
      "const editing = $derived(route.name === 'machine' ? machines.find((machine) => machine.id === route.id) : undefined)",
    )
    expect(source).toContain(
      'const taken = $derived(machines.filter((machine) => machine.id !== editing?.id).map((machine) => machine.name))',
    )
    expect(source).toContain('const reload = () => commands.machinesList().then(remember).catch(toasts.failed)')
    expect(source).toContain(
      '{:else if editing !== undefined} <Machine machine={editing} {taken} connection={editing.id === current.machine ? current.connection : null} {backTo} onback={goBack} onchanged={reload} onremoved={() => demoExit.removed(editing.demo, removed)} adding={rescanning} />',
    )
  })

  it('opens a machine with Add route open when Machines asks to scan it again', () => {
    expect(source).toContain(
      "const rescanning = $derived(route.name === 'machine' && route.adding === true)",
    )
  })

  it('leaves a deleted machine for Machines, connecting no other, and for the empty screen after the last', () => {
    expect(source).toContain(
      'const removed = async () => { router.back() await reload() router.setBase(routeFor(current, machines.length)) }',
    )
    expect(source.match(/join\(/g)).toHaveLength(3)
  })

  it('listens before loading, and sends toasts and failures to the stack', () => {
    expect(source).toContain('events.toast.listen((event) => toasts.push(event.payload)),')
    expect(source).toContain('events.agentsChanged.listen((event) => show(apply(current, event.payload))),')
    expect(source).toContain('Promise.all(listening).then(load).catch(toasts.failed)')
  })

  it('leaves the demo through its exit, which goes back to the board and loads again as on opening', () => {
    expect(source).toContain(
      'const demoExit = new DemoExit(commands, { root: () => router.root(), load, reload, failed: toasts.failed })',
    )
  })

  it('joins a machine picked in Machines through the demo exit, which lists the machines again after the demo', () => {
    expect(source).toContain('const pick = (machine: number) => demoExit.switched(current.machine, join(machine))')
  })

  it('enters the demo on its board, shown as connecting to it before it starts so none of its events is lost, then lists it', () => {
    expect(source).toContain(
      'const tryDemo = async () => { show(connecting(DEMO_MACHINE)) router.root() await commands.demoStart(zoneOffset(new Date())) await reload() }',
    )
    expect(source.match(/tryDemo\(\)/g)).toHaveLength(2)
  })

  it('loads the agents with the state, and never the session', () => {
    expect(source).toContain('commands.connectionState(), commands.agents(), commands.scheduled(), ])')
    expect(source).toContain('screen(state, agents)')
    expect(source).not.toMatch(/session/i)
  })

  it('shows the connection bar on home, the recap, an agent, a bot and a terminal of another machine in one pane, and puts the board, the agent and the toasts below it', () => {
    expect(source).toContain("const chatty = $derived(route.name === 'agent' || route.name === 'terminal')")
    expect(source).toContain("const barred = $derived(!split && (steered || chatty || route.name === 'bot'))")
    expect(source).toContain('const picking = $derived(pickable(split, route.name))')
    expect(source).toContain(
      "{#snippet bar()} <ConnectionBar connection={current.connection} machineName={barMachine.name} demo={barMachine.demo} bind:height={barHeight} menuOpen={covers.shown === 'menu'} onmenu={steered && !split ? () => covers.menu() : undefined} onpick={picking ? (from) => covers.picker(from) : undefined} onleave={() => void demoExit.leave().catch(toasts.failed)} /> {#if tip.shown} <MenuTip text={TIP} below={barHeight} ondismiss={() => tip.dismiss()} /> {/if} {/snippet}",
    )
    expect(source).toContain('{:else} {#if barred} {@render bar()} {/if} <div class="page"')
    expect(source).toContain(
      "style:transform={translated(shift)}> {#if route.name === 'home'} {#if !split} {@render board()} {:else if (current.agents?.length ?? 0) > 0} <p class=\"unchosen\">Choose an agent</p> {/if}",
    )
    expect(source).toContain('{:else} <NoMachines onadded={added} ondemo={() => void tryDemo().catch(toasts.failed)} /> {/if}')
    expect(source).toContain(
      "{#snippet board()} <Board machine={current.machine} agents={current.agents} connection={current.connection} {closer} {selected} below={!split || telling ? barHeight : 0} {failed} paired={pairedName(barMachine)} onopen={choose} onstart={start} onissues={startFromIssue} onmachines={() => covers.picker()} onscheduled={() => router.settle({ name: 'scheduled' })} press={commands.keys} onfailed={(message) => toasts.push({ level: 'error', message })} /> {/snippet}",
    )
    expect(source).toContain(
      'const toastsBelow = $derived(viewed !== undefined ? terminalHead : barred ? barHeight : 0)',
    )
    expect(source).toContain(
      '<ToastStack items={toasts.items} ondismiss={(id) => toasts.dismiss(id)} onhold={(id) => toasts.hold(id)} onrelease={(id) => toasts.release(id)} below={toastsBelow} />',
    )
  })

  it('splits into two panes in a wide window over the board, unless the terminal takes the whole width, and marks the sidebar', () => {
    expect(source).toContain('$effect(() => layout.watch(globalThis))')
    expect(source).toContain(
      'const split = $derived(splits(layout.wide, router.base.name, layout.full && viewed !== undefined))',
    )
    expect(source).toContain(
      "$effect(() => { const root = document.documentElement root.classList.toggle('split', split) root.classList.toggle('sided', nav === 'sidebar') return () => root.classList.remove('split', 'sided') })",
    )
  })

  it('marks the root while a mouse, trackpad or pen is in use, and unmarks it when it stops watching', () => {
    expect(source).toContain(
      "$effect(() => { const root = document.documentElement const stop = watchPointer(document, (on) => root.classList.toggle('pointing', on)) return () => { stop() root.classList.remove('pointing') } })",
    )
  })

  it('keeps the bar, while it tells, and the board in the side in two panes, right of the menu, beside the terminal too, following the keyboard', () => {
    expect(source).toContain(
      '{#if split} <aside class="side" style:top={keyboard.covered ? `${keyboard.offset}px` : undefined} style:height={keyboard.covered ? `${keyboard.height}px` : undefined} > {#if telling} {@render bar()} {/if} {@render board()} </aside> {/if}',
    )
    expect(source).toContain('const keyboard = new Keyboard(globalThis)')
    expect(source).toContain('$effect(() => keyboard.watch())')
    expect(source).toContain(
      '.side { position: fixed; top: 0; bottom: 0; left: var(--nav); z-index: 2; box-sizing: border-box; width: var(--side); padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); overflow-y: auto; overscroll-behavior: contain; border-right: 1px solid var(--border); }',
    )
    expect(source).toContain('.page { margin-left: var(--pane-left); }')
    expect(source.match(/\{@render bar\(\)\}/g)).toHaveLength(2)
    expect(source.match(/\{@render board\(\)\}/g)).toHaveLength(2)
  })

  it('replaces the detail with what the side opens in two panes, and stacks it in one', () => {
    expect(source).toContain('const side = (next: Route) => (split ? router.settle(next) : router.go(next))')
    expect(source).toContain("const agentOf = (pane: number): Route => ({ name: 'agent', machine: current.machine, pane })")
    expect(source).toContain('const choose = (pane: number) => side(agentOf(pane))')
    expect(source).toContain("onadd={() => goFromCover({ name: 'add-machine' })}")
  })

  it('always stacks an agent opened from a chat, so it goes back to its parent', () => {
    expect(source).toContain('const open = (pane: number) => router.go(agentOf(pane))')
    expect(source).toContain('onback={goBack} onopen={open}')
  })

  it('marks the shown agent of the shown machine in two panes, and drops the back button straight over the board', () => {
    expect(source).toContain(
      'const selected = $derived(split && pane !== null && owner === current.machine ? pane : null)',
    )
    expect(source).toContain("const rooted = $derived(split && router.below?.name === 'home')")
  })

  it('keeps one closer per shown machine, fed every listed board and never a list it does not have', () => {
    expect(source).toContain('const shownMachine = $derived(current.machine)')
    expect(source).toContain(
      'const closerOf = (machine: number) => new CloseAgent(commands, (toast) => toasts.push(toast), (panes) => router.closed(machine, panes)) const closer = $derived(shownMachine === null ? null : closerOf(shownMachine))',
    )
    expect(source).toContain(
      '$effect(() => { const { agents } = current if (closer !== null && agents !== null) { untrack(() => closer.seen(agents)) } })',
    )
    expect(source.match(/new CloseAgent\(/g)).toHaveLength(1)
  })

  it('goes back to the board once the agent shown, or its terminal, closes, before its chat could say it is gone', () => {
    expect(source.indexOf('chat.see(machine, agents, waiting, closing)')).toBeLessThan(source.indexOf('closer.seen(agents)'))
    expect(source).toContain('(panes) => router.closed(machine, panes)')
  })

  it('opens a chat for the tapped pane on its own machine, kept alive under its terminal and under Machines, and goes back from it', () => {
    expect(source).toContain('const opening = $derived(router.opened)')
    expect(source).toContain('const pane = $derived(opening?.pane ?? null)')
    expect(source).toContain('const owner = $derived(opening?.machine ?? null)')
    expect(source).toContain(
      'const chat = $derived( pane === null ? null : new Chat( owner, pane, commands.messages, commands.send, commands.keys, commands.markSeen, images, haptics, timers, asker, ), )',
    )
    expect(source).not.toContain('LocalHistory')
    expect(source).toContain(
      'const images: Images = { attach: commands.attach, attachPasted: commands.attachPasted, acceptPastes: commands.acceptPastes, paste: commands.pasteAttached, unpaste: commands.unpaste, discard: commands.discard, }',
    )
    expect(source).toContain(
      'const asker: Asker = { open: commands.questionOpen, close: commands.questionClose, listen: (heard) => events.questionChanged.listen((event) => heard(event.payload)), }',
    )
    expect(source).toContain(
      "<Agent {chat} {context} agents={current.agents} connection={current.connection} {closer} {backTo} below={split ? 0 : barHeight} topmost={split} {rooted} {starting} onback={goBack} onopen={open} onfailed={(message) => toasts.push({ level: 'error', message })} ontoast={(toast) => toasts.push(toast)} onterminal={terminal} onworkspace={enter} onstart={startIn} />",
    )
  })

  it('gives the chat every list of agents, and reads once its row is seen', () => {
    expect(source).toContain(
      '$effect(() => { const { machine, agents } = current if (chat !== null) { const waiting = starting !== null const closing = closer?.closing(chat.pane) ?? false untrack(() => chat.see(machine, agents, waiting, closing)) } })',
    )
    expect(source).toContain('const seen = $derived(chat?.row != null)')
    expect(source).toContain('$effect(() => { if (chat !== null && seen) { untrack(() => chat.refresh()) } })')
  })

  it('lets the chat go once it is left, so that its images waiting on the phone are dropped', () => {
    expect(source).toContain('$effect(() => { const opened = chat return () => opened?.leave() })')
  })

  it('watches the chat for done only while its agent or its terminal is on top and the page shows', () => {
    expect(source).toContain('const inView = $derived(chatOf(route) === null ? null : chat)')
    expect(source).toContain(
      '$effect(() => { const watched = inView if (watched !== null) { return untrack(() => whileShown(document, () => watched.watchDone())) } })',
    )
  })

  it("names the route below for the back button, from the saved machines and the active machine's rows", () => {
    expect(source).toContain(
      'const lookups: Lookups = { machineName: (id) => machines.find((machine) => machine.id === id)?.name, agentRow: (opened) => opened.machine === current.machine ? current.agents?.find((row) => row.pane === opened.pane) : undefined, listed: () => current.agents ?? [], }',
    )
    expect(source).toContain('const backTo = $derived(titleOf(router.below, lookups))')
  })

  it('opens Start from the board on the active machine, with its connection and without the bar', () => {
    expect(source).toContain(
      "const start = () => { if (current.machine !== null) { side({ name: 'start', machine: current.machine }) } }",
    )
    expect(source).not.toContain('agents?.[0]?.boot')
    expect(source).toContain(
      "{:else if route.name === 'start'} <Start connection={current.connection} issue={route.issue} workspace={route.workspace} prompt={route.prompt} {backTo} onback={goBack} onstarted={started} onscheduled={scheduledLater} onissues={listIssues} {usage} /> {:else if route.name === 'issues'}",
    )
  })

  it("opens Start from an agent on the active machine, with the agent's workspace chosen", () => {
    expect(source).toContain(
      "const startIn = (workspace: number) => { if (current.machine !== null) { router.go({ name: 'start', machine: current.machine, workspace }) } }",
    )
  })

  it('lists the issues on the machine of Start, opens a tapped one with its project and starts on it where it may, from the workspace Start was opened on', () => {
    expect(source).toContain(
      "const listIssues = () => { const at = router.current if (at.name === 'start') { router.go({ name: 'issues', machine: at.machine }) } }",
    )
    expect(source).toContain(
      "const openIssue = (row: Found) => { if (issues !== null && issues.boot !== null) { const { project, repository, key, source } = row router.go({ name: 'issue', machine: issues.machine, project, repository, key, source, boot: issues.boot }) } }",
    )
    expect(source).toContain(
      "const whereOf = (shown: Extract<Route, { name: 'issue' }>): Where => issues?.whereOf(shown, router.latest('start')?.workspace) ?? { project: null, places: [] }",
    )
    expect(source).toContain(
      "const startOn = (starting: StartingIssue) => { if (issue !== null) { router.go({ name: 'start', machine: issue.machine, issue: starting }) } }",
    )
    expect(source).toContain(
      "{:else if route.name === 'issues'} {#if issues !== null} <Issues {issues} {backTo} onback={goBack} onopen={openIssue} /> {/if} {:else if route.name === 'issue'} {#if issue !== null} <Issue {issue} where={whereOf(route)} {backTo} onback={goBack} onstart={startOn} /> {/if} {:else if route.name === 'usage'}",
    )
  })

  it('keeps one usage state for the shown machine and reads it while the menu or Start shows, or at each screen of two panes, and the machine is connected', () => {
    expect(source).toContain(
      'const usage = $derived(shownMachine === null ? null : new UsageState(shownMachine, commands))',
    )
    expect(source).toContain("const metered = $derived(covers.shown === 'menu' || route.name === 'start')")
    expect(source).toContain(
      "$effect(() => { const state = usage if (state !== null && (metered || glanced !== null) && current.connection.state === 'connected') { untrack(() => void state.load('machine')) } })",
    )
    expect(source).toContain('const glanced = $derived(split ? route : null)')
    expect(source).not.toContain('setInterval')
  })

  it('shows the usage of the shown machine under its name, read while connected', () => {
    expect(source).toContain(
      "{:else if route.name === 'usage'} {#if usage !== null} <Usage {usage} machineName={barMachine.name} connected={current.connection.state === 'connected'} {backTo} onback={goBack} /> {/if} {:else if route.name === 'recap'}",
    )
  })

  it('keeps one state of the listed project and one of the read issue while they are in the stack, reading them on untracked and leaving them after', () => {
    expect(source).toContain("const listing = $derived(router.latest('issues'))")
    expect(source).toContain(
      'const issues = $derived(listing === null ? null : new IssuesState(listing.machine, commands))',
    )
    expect(source).toContain("const shown = $derived(router.latest('issue'))")
    expect(source).toContain(
      'const issue = $derived(shown === null ? null : new IssueState(shown.machine, shown, commands))',
    )
    expect(source).toContain(
      'const kept = (state: IssuesState | IssueState | RunState | null) => { if (state === null) { return } untrack(() => void state.load()) return () => state.stop() }',
    )
    expect(source).toContain('$effect(() => kept(issues)) $effect(() => kept(issue))')
  })

  it('reads the issues again when the connection comes back', () => {
    expect(source).toContain(
      "$effect(() => { const connected = current.connection.state === 'connected' const watched = [issues, issue] untrack(() => watched.forEach((state) => void state?.see(connected))) })",
    )
  })

  it('puts the agent it started on the board in place of Start and all under it, says it is starting and tells its warning', () => {
    expect(source).toContain(
      "const started = (placed: Started, agent: string) => { const at = router.current if (at.name === 'start') { launched = agent router.settle({ name: 'agent', machine: at.machine, pane: placed.pane, starting: true }) } else { toasts.push({ level: 'info', message: `${agent} started` }) } if (placed.warning !== null) { toasts.push({ level: 'info', message: placed.warning }) } }",
    )
    expect(source).toContain(
      "const starting = $derived(route.name === 'agent' && route.starting === true ? launched : null)",
    )
  })

  it('shows Scheduled in place of Start and all under it once scheduled, or says so when Start is gone', () => {
    expect(source).toContain(
      "const scheduledLater = () => { if (router.current.name === 'start') { router.settle({ name: 'scheduled' }) } else { toasts.push({ level: 'info', message: 'Scheduled' }) } }",
    )
  })

  it('reads again on a status change of its pane on its machine, or of the whole machine', () => {
    expect(source).toContain(
      'events.paneStatusChanged.listen((event) => { if (chat !== null && touches(event.payload, chat.machine, chat.pane)) { void chat.refresh() } if (event.payload.pane === null) { bots?.reopened(event.payload.machine) } }),',
    )
    expect(source).not.toContain('chat.lose()')
  })

  it('tells the chat when the last message of its pane on its machine changed', () => {
    expect(source).toContain(
      'events.lastMessageChanged.listen((event) => { if (chat !== null && touches(event.payload, chat.machine, chat.pane)) { chat.heardMessage() } }),',
    )
  })

  it("opens an agent's terminal on top of it, on the machine the agent runs on", () => {
    expect(source).toContain(
      "const terminal = (row: AgentRow) => { if (current.machine !== null) { router.go({ name: 'terminal', machine: current.machine, row }) } }",
    )
  })

  it('shows the terminal on top of everything only on its own machine, going back from it and putting the toasts below its bar', () => {
    expect(source).toContain('const viewed = $derived(openedTerminal(route, current))')
    expect(source).toContain(
      '{#if viewed !== undefined} <Terminal machine={viewed.machine} row={viewed.row} {backTo} {shift} onback={goBack} onfailed={toasts.failed} bind:height={terminalHead} />',
    )
  })

  it("opens the workspace of an agent on top of it, on the active machine, on its Changes tab unless told another", () => {
    expect(source).toContain(
      "const enter = (workspace: number, title: string, boot: string, tab: WorkspaceTab = 'changes') => { if (current.machine !== null) { router.go({ name: 'workspace', machine: current.machine, workspace, boot, title, tab }) } }",
    )
  })

  it('draws the workspace with its tab, swapping tabs in place, a diff and a file above it, and the whole file of a diff above the diff', () => {
    expect(source).toContain(
      "{:else if route.name === 'workspace'} {#if changes !== null && files !== null && pullRequest !== null} <Workspace title={route.title} tab={route.tab} {changes} {files} pull={pullRequest} {backTo} onback={goBack} ontab={(tab) => router.retab(tab)} onchange={change} onfile={read} /> {/if} {:else if route.name === 'change'} {#if changes !== null} <Diff path={route.path} {changes} {backTo} onback={goBack} onfile={read} /> {/if} {:else if route.name === 'file'} {#if files !== null} <File path={route.path} {files} {backTo} onback={goBack} /> {/if} {:else if route.name === 'start'}",
    )
    expect(source).not.toContain('const whole')
  })

  it("reads a file of the list and opens its diff in the list's mode", () => {
    expect(source).toContain(
      "const change = (path: string) => { if (changes !== null) { void changes.open(path) const { machine, workspace, boot } = changes router.go({ name: 'change', machine, workspace, boot, path }) } }",
    )
  })

  it('reads a file of the tree, of the search or of a diff each time it opens it', () => {
    expect(source).toContain(
      "const read = (path: string) => { if (files !== null) { void files.open(path) const { machine, workspace, boot } = files router.go({ name: 'file', machine, workspace, boot, path }) } }",
    )
  })

  it('goes back through one action that drops the open diff or file only when leaving it, listing nothing itself', () => {
    expect(source).toContain(
      "const goBack = () => { const top = router.current.name if (top === 'change') { changes?.closeDiff() } if (top === 'file') { files?.closeFile() } router.back() }",
    )
    expect(source.match(/onback=\{goBack\}/g)).toHaveLength(13)
    expect(source).not.toContain('onback={() =>')
    expect(source).not.toContain('leaveDiff')
    expect(source).not.toContain('leaveFile')
  })

  it('keeps the queue of the machine that sent it, read at the first load and on every change', () => {
    expect(source).toContain('let queued = $state<ScheduledChanged | null>(null)')
    expect(source).toContain('if (state.machine !== null) { queued = { machine: state.machine, entries } }')
    expect(source).toContain('events.scheduledChanged.listen((event) => (queued = event.payload)),')
    expect(source).toContain(
      'const scheduled = $derived(queued !== null && queued.machine === current.machine ? queued.entries : null)',
    )
    expect(source).toContain('const failed = $derived(failing(scheduled ?? []))')
  })

  it('runs, pauses and resumes for the shown machine, freeing a busy entry once a new list arrives', () => {
    expect(source).toContain(
      'const scheduling = $derived(shownMachine === null ? null : new Scheduling(commands, (toast) => toasts.push(toast)))',
    )
    expect(source).toContain(
      '$effect(() => { if (scheduled !== null && scheduling !== null) { untrack(() => scheduling.seen()) } })',
    )
  })

  it('shows the scheduled work under the bar, and the run asked for while it is in the stack', () => {
    expect(source).toContain(
      "{:else if route.name === 'scheduled'} {#if current.machine !== null} {@const machine = current.machine} <Scheduled entries={scheduled} agents={current.agents} connection={current.connection} {scheduling} below={split ? 0 : barHeight} onopen={open} onrun={(entry) => openRun(machine, entry.id, entry.label)} /> {/if} {:else if route.name === 'scheduled-run'} {#if run !== null} <Run {run} title={route.label} {backTo} onback={goBack} /> {/if} {:else if route.name === 'todo'}",
    )
    expect(source).toContain("const showing = $derived(router.latest('scheduled-run'))")
    expect(source).toContain(
      'const run = $derived(showing === null ? null : new RunState(showing.machine, showing.id, commands))',
    )
    expect(source).toContain('$effect(() => kept(issue)) $effect(() => kept(run))')
    expect(source).toContain(
      "const openRun = (machine: number, id: number, label: string) => router.go({ name: 'scheduled-run', machine, id, label })",
    )
  })

  it('makes the three states of the entered workspace together, under any tab, a diff and a file', () => {
    expect(source).toContain('const entered = $derived(router.workspace)')
    expect(source).toContain('const enteredMachine = $derived(entered?.machine ?? null)')
    expect(source).toContain('const enteredWorkspace = $derived(entered?.workspace ?? null)')
    expect(source).toContain('const enteredBoot = $derived(entered?.boot ?? null)')
    expect(
      source.match(
        /enteredMachine === null \|\| enteredWorkspace === null \|\| enteredBoot === null \? null : new (ChangesState|FilesState|PullRequestState)\( enteredMachine, enteredWorkspace, enteredBoot,/g,
      ),
    ).toHaveLength(3)
  })

  it('follows the changes from the moment the workspace opens, once it listens, and leaves them after', () => {
    expect(source).toContain(
      'follow: commands.changesFollow, unfollow: commands.changesUnfollow, read: commands.changesFile, mark: commands.changesViewed, }, (toast) => toasts.push(toast),',
    )
    expect(source).toContain(
      'const listening = events.changesChanged.listen((event) => state.see(event.payload)) listening.then(() => state.start()).catch(toasts.failed) return () => { state.stop() listening.then((unlisten) => unlisten()).catch(toasts.failed) }',
    )
  })

  it('lists the tree each time its tab shows, untracked so its own writes do not stop it, and leaves the files after', () => {
    expect(source).toContain(
      '{ list: commands.filesList, read: commands.filesRead, search: commands.filesSearch, stopSearch: commands.filesSearchStop, }, (toast) => toasts.push(toast),',
    )
    expect(source).toContain('$effect(() => { const state = files if (state === null) { return } return () => state.stop() })')
    expect(source).toContain("const treeShown = $derived(route.name === 'workspace' && route.tab === 'files')")
    expect(source).toContain(
      '$effect(() => { const state = files if (state !== null && treeShown) { untrack(() => void state.refresh()) } })',
    )
  })

  it('asks for the pull request each time its tab shows, untracked, and leaves it after', () => {
    expect(source).toContain('{ read: commands.pullRequest }, (toast) => toasts.push(toast),')
    expect(source).toContain('$effect(() => { const state = pullRequest if (state === null) { return } return () => state.stop() })')
    expect(source).toContain("const pullShown = $derived(route.name === 'workspace' && route.tab === 'pr')")
    expect(source).toContain(
      '$effect(() => { const state = pullRequest if (state !== null && pullShown) { untrack(() => void state.refresh()) } })',
    )
  })

  it('goes back with the edge swipe on iOS over another screen, opens the menu with it on the board, and never while the scanner or a cover is open', () => {
    expect(source).toContain('const edged = $derived(edgeSwipe(platform, route.name, router.below, split))')
    expect(source).toContain(
      "$effect(() => { if (edged === 'none') { return } const menu = edged === 'menu' return watchBackSwipe(document, { enabled: () => !document.documentElement.classList.contains('scanning') && covers.shown === null, width: () => (menu ? menuWidth : innerWidth), reduced: prefersReducedMotion, onshift: (next) => (menu ? (pull = next) : (shift = next)), onback: menu ? () => covers.menu() : goBack, }) })",
    )
    expect(source.match(/watchBackSwipe\(/g)).toHaveLength(1)
  })

  it("takes android's back button only while it goes back, closes a cover or cancels the scanner, deciding when pressed", () => {
    expect(source).toContain(
      'const pressed = () => backPressed(platform, router.below, openScanner.scanning, covers.shown !== null)',
    )
    expect(source).toContain('const backHandled = $derived(handled(pressed()))')
    expect(source).toContain(
      '$effect(() => { if (!backHandled) { return } return watchBackButton({ pressed, onback: goBack, onscan: () => void openScanner.stop(), oncover: () => covers.shut(), failed: toasts.failed, }) })',
    )
    expect(source.match(/watchBackButton\(/g)).toHaveLength(1)
  })

  it('slides every screen but the connection bar and the toasts, and the terminal on its own', () => {
    expect(source).toContain('let shift = $state<Shift>(RESTING)')
    expect(source).toContain(
      '{#if barred} {@render bar()} {/if} <div class="page" class:sliding={shift.x > 0} class:settling={shift.eased} style:transform={translated(shift)}>',
    )
    expect(source).toContain(
      "<NoMachines onadded={added} ondemo={() => void tryDemo().catch(toasts.failed)} /> {/if} </div> {/if} {#if covers.shown === 'picker'}",
    )
    expect(source).toContain('let pull = $state<Shift>(RESTING)')
    expect(source.match(/translated\(shift\)/g)).toHaveLength(1)
  })

  it('shows a terminal of another machine as the gone agent', () => {
    expect(source).toContain(
      "{:else if chatty} {#if chat !== null && context !== null} <Agent {chat} {context} agents={current.agents} connection={current.connection} {closer} {backTo} below={split ? 0 : barHeight} topmost={split} {rooted} {starting} onback={goBack} onopen={open} onfailed={(message) => toasts.push({ level: 'error', message })} ontoast={(toast) => toasts.push(toast)} onterminal={terminal} onworkspace={enter} onstart={startIn} /> {/if} {:else if route.name === 'workspace'}",
    )
  })
})
