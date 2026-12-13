import { describe, expect, it } from 'vitest'
import type { AgentRow_Serialize as AgentRow } from './bindings'
import * as connection from './connection'
import { chatOf, openedTerminal, type Route, Router, routeFor, type WorkspaceOf } from './router.svelte'

const HOME = { name: 'home' } as const
const NO_MACHINES = { name: 'no-machines' } as const
const ADD_MACHINE = { name: 'add-machine' } as const
const MACHINE = { name: 'machine', id: 2 } as const
const AGENT = { name: 'agent', machine: 1, pane: 7 } as const
const START = { name: 'start', machine: 1 } as const
const STARTING = { name: 'agent', machine: 1, pane: 7, starting: true } as const
const ROW: AgentRow = {
  boot: 'b1',
  agent: 'claude',
  title: null,
  status: 'working',
  since: null,
  parent: null,
  depth: 0,
  role: null,
  rank_status: 'working',
  pull_request: null,
  context: null,
  compacted: false,
  conversation: null,
  pane: 7,
  tab: 3,
  tab_name: 'fix login',
  workspace: 2,
  workspace_name: 'main',
  workspace_count: 1,
  project: 1,
  project_name: 'app',
}
const TERMINAL = { name: 'terminal', machine: 1, row: ROW } as const
const IN_WORKSPACE = { machine: 1, workspace: 2, boot: 'b1' } as const
const WORKSPACE = { name: 'workspace', ...IN_WORKSPACE, title: 'app › main', tab: 'changes' } as const
const TREE = { ...WORKSPACE, tab: 'files' } as const
const CHANGE = { name: 'change', ...IN_WORKSPACE, path: 'src/app.rs' } as const
const FILE = { name: 'file', ...IN_WORKSPACE, path: 'src/main.rs' } as const
const WHOLE = { name: 'file', ...IN_WORKSPACE, path: 'src/app.rs' } as const
const CONNECTED = { state: 'connected', route: 'ws://127.0.0.1:7000' } as const
const ISSUES = { name: 'issues', machine: 1 } as const
const ISSUE = {
  name: 'issue',
  machine: 1,
  project: 4,
  repository: true,
  key: '#41',
  source: 'github',
  boot: 'b1',
} as const
const ON_ISSUE: Route = {
  name: 'start',
  machine: 1,
  issue: {
    project: 4,
    places: [],
    issue: {
      source: 'github',
      key: '#41',
      title: 'Checkout forgets the coupon',
      url: 'https://github.com/acme/shop/issues/41',
      state: 'open',
      closed: false,
      labels: [],
      author: 'grace',
      updated_at: '2026-11-09T09:20:24Z',
      branch: 'issue-41-checkout-forgets-the-coupon',
      project: 4,
    },
    prompt: 'https://github.com/acme/shop/issues/41',
  },
}

describe('Router', () => {
  it('starts on the route it is given', () => {
    expect(new Router(NO_MACHINES).current).toEqual(NO_MACHINES)
  })

  it('goes to a route on top of the current one', () => {
    const router = new Router(HOME)
    router.go(ADD_MACHINE)
    expect(router.current).toEqual(ADD_MACHINE)
  })

  it('goes back to the route below', () => {
    const router = new Router(HOME)
    router.go(ADD_MACHINE)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('swaps the base and keeps the routes on top of it', () => {
    const router = new Router(NO_MACHINES)
    router.go(ADD_MACHINE)
    router.setBase(HOME)
    expect(router.current).toEqual(ADD_MACHINE)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('keeps the base as it is when it is set to one of the same name', () => {
    const base = { name: 'home' } as const
    const router = new Router(base)
    router.go(ADD_MACHINE)
    router.setBase({ name: 'home' })
    expect(router.current).toEqual(ADD_MACHINE)
    router.back()
    expect(router.current).toBe(base)
  })

  it('replaces the only route without leaving one below', () => {
    const router = new Router(NO_MACHINES)
    router.setBase(HOME)
    expect(router.current).toEqual(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('empties the stack when the base becomes the empty screen', () => {
    const router = new Router(HOME)
    router.go(ADD_MACHINE)
    router.go(MACHINE)
    router.setBase(NO_MACHINES)
    expect(router.current).toEqual(NO_MACHINES)
    router.back()
    expect(router.current).toEqual(NO_MACHINES)
  })

  it('empties the stack even when the empty screen is already its base', () => {
    const router = new Router(NO_MACHINES)
    router.go(ADD_MACHINE)
    router.setBase(NO_MACHINES)
    expect(router.current).toEqual(NO_MACHINES)
  })

  it('keeps the empty screen as it is when it is set again', () => {
    const base = { name: 'no-machines' } as const
    const router = new Router(base)
    router.setBase({ name: 'no-machines' })
    expect(router.current).toBe(base)
  })

  it('keeps Add machine on top when the active machine is removed and others remain', () => {
    const router = new Router(HOME)
    router.go(ADD_MACHINE)
    const removed = connection.apply(connection.connecting(1), { machine: 1, connection: { state: 'none' } })
    router.setBase(routeFor(removed, 1))
    expect(router.current).toEqual(ADD_MACHINE)
  })

  it('goes back one route at a time down to the base', () => {
    const router = new Router(HOME)
    router.go(ADD_MACHINE)
    router.go(MACHINE)
    router.back()
    expect(router.current).toEqual(ADD_MACHINE)
    router.back()
    expect(router.current).toEqual(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('stays on the only route when going back', () => {
    const router = new Router(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('goes to an agent from home and back', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    expect(router.current).toEqual(AGENT)
    router.back()
    expect(router.current).toEqual(HOME)
  })
})

describe('Router.below', () => {
  it.each<[string, Route[], Route | null]>([
    ['nothing under the only route', [], null],
    ['the base under one route', [AGENT], HOME],
    ['the route just under the top one', [AGENT, WORKSPACE], AGENT],
  ])('is %s', (_, routes, below) => {
    const router = new Router(HOME)
    routes.forEach((route) => router.go(route))
    expect(router.below).toEqual(below)
  })

  it('follows the stack going back', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(WORKSPACE)
    router.back()
    expect(router.below).toEqual(HOME)
  })
})

describe('Router.over', () => {
  const RECAP = { name: 'recap' } as const

  it.each<[string, Route[], Route | null]>([
    ['nothing on the base alone', [], null],
    ['the route right over the base', [RECAP], RECAP],
    ['still that route with more stacked over it', [RECAP, AGENT, WORKSPACE], RECAP],
  ])('is %s', (_, routes, over) => {
    const router = new Router(HOME)
    routes.forEach((route) => router.go(route))
    expect(router.over).toEqual(over)
  })

  it('settles the recap over the base, dropping what was open', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(WORKSPACE)
    router.settle(RECAP)
    expect(router.current).toEqual(RECAP)
    expect(router.below).toEqual(HOME)
    expect(router.over).toEqual(RECAP)
  })

  it('settles the TODO list over the base the same way', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.settle({ name: 'todo' })
    expect(router.current).toEqual({ name: 'todo' })
    expect(router.below).toEqual(HOME)
  })
})

describe('Router.base', () => {
  it('is the first route, under every other', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(WORKSPACE)
    expect(router.base).toEqual(HOME)
  })

  it('follows a new base', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.setBase(NO_MACHINES)
    expect(router.base).toEqual(NO_MACHINES)
  })
})

describe('Router.setBase with an agent or its terminal open', () => {
  it('stays on an agent while the connection settles on home', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.setBase(HOME)
    expect(router.current).toEqual(AGENT)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('leaves only the empty screen once the machine is gone', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.setBase(NO_MACHINES)
    expect(router.current).toEqual(NO_MACHINES)
    router.back()
    expect(router.current).toEqual(NO_MACHINES)
  })

  it('leaves only home once a machine is added', () => {
    const router = new Router(NO_MACHINES)
    router.setBase(HOME)
    expect(router.current).toEqual(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('stays on a terminal opened from an agent while the connection settles on home', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(TERMINAL)
    router.setBase(HOME)
    expect(router.current).toBe(TERMINAL)
    router.back()
    expect(router.current).toEqual(AGENT)
  })

  it('drops a terminal once its machine is gone', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(TERMINAL)
    router.setBase(NO_MACHINES)
    expect(router.current).toEqual(NO_MACHINES)
  })

  it('keeps the route it settles on when it is already there', () => {
    const first = { name: 'home' } as const
    const router = new Router(first)
    router.setBase({ name: 'home' })
    expect(router.current).toBe(first)
  })
})

describe('routeFor', () => {
  it('shows home with a machine', () => {
    expect(routeFor(connection.screen({ machine: 1, connection: CONNECTED }, null), 1)).toEqual(HOME)
  })

  it('shows home while connecting to a machine just added', () => {
    expect(routeFor(connection.connecting(3), 0)).toEqual(HOME)
  })

  it('shows the empty screen without a machine', () => {
    expect(routeFor(connection.screen({ machine: null, connection: { state: 'none' } }, null), 0)).toEqual(NO_MACHINES)
  })

  it('goes back to the empty screen once the last machine is removed', () => {
    const current = connection.screen({ machine: 1, connection: CONNECTED }, null)
    const removed = connection.apply(current, { machine: 1, connection: { state: 'none' } })
    expect(routeFor(removed, 0)).toEqual(NO_MACHINES)
  })

  it('stays home without a connection once the active machine is removed and others remain', () => {
    const current = connection.screen({ machine: 1, connection: CONNECTED }, null)
    const removed = connection.apply(current, { machine: 1, connection: { state: 'none' } })
    expect(routeFor(removed, 2)).toEqual(HOME)
  })
})

const on = (machine: number | null, agents: AgentRow[] | null): connection.Screen => ({
  machine,
  connection: CONNECTED,
  agents,
})

describe('openedTerminal', () => {
  it('opens the terminal on the machine it was opened on', () => {
    expect(openedTerminal(TERMINAL, on(1, null))).toBe(TERMINAL)
  })

  it('opens no terminal of another machine, so its tab id is not opened on the new one', () => {
    expect(openedTerminal(TERMINAL, on(2, [ROW]))).toBeUndefined()
    expect(openedTerminal(TERMINAL, on(null, null))).toBeUndefined()
  })

  it('opens nothing on another route', () => {
    expect(openedTerminal(AGENT, on(1, [ROW]))).toBeUndefined()
  })

  it('shows no terminal once the active machine switches under it', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(TERMINAL)
    router.setBase(HOME)
    expect(router.current).toBe(TERMINAL)
    expect(openedTerminal(router.current, on(2, [ROW]))).toBeUndefined()
  })
})

describe('chatOf', () => {
  it("is the agent's pane and machine on its screen and under its terminal", () => {
    expect(chatOf(AGENT)).toEqual({ machine: 1, pane: 7 })
    expect(chatOf({ ...TERMINAL, machine: 2, row: { ...ROW, pane: 9 } })).toEqual({ machine: 2, pane: 9 })
  })

  it.each([HOME, NO_MACHINES, ADD_MACHINE, MACHINE, START, WORKSPACE, TREE, CHANGE, FILE, ISSUES, ISSUE])('is none elsewhere', (route) => {
    expect(chatOf(route)).toBeNull()
  })

  it('keeps the machine the agent was opened on, after switching from a machine and going back', () => {
    const router = new Router(HOME)
    router.go(AGENT)
    router.go(MACHINE)
    router.setBase(HOME)
    router.back()
    expect(chatOf(router.current)).toEqual({ machine: 1, pane: 7 })
  })
})

const routed = (...routes: Route[]) => {
  const router = new Router(HOME)
  routes.forEach((route) => router.go(route))
  return router
}

const opened = (...routes: Route[]) => routed(...routes).opened

describe('Router, the opened chat', () => {
  it('is none on the board', () => {
    expect(opened()).toBeNull()
    expect(new Router(NO_MACHINES).opened).toBeNull()
  })

  it("is the agent's on its screen and under its terminal", () => {
    expect(opened(AGENT)).toEqual({ machine: 1, pane: 7 })
    expect(opened(AGENT, { ...TERMINAL, row: { ...ROW, pane: 9 } })).toEqual({ machine: 1, pane: 9 })
  })

  it("stays the agent's under a machine opened over it, so the chat lives on", () => {
    expect(opened(AGENT, MACHINE)).toEqual({ machine: 1, pane: 7 })
  })

  it('is none under a machine opened from the board, or under Add machine', () => {
    expect(opened(MACHINE)).toBeNull()
    expect(opened(AGENT, ADD_MACHINE)).toBeNull()
  })
})

describe('Router, a workspace', () => {
  it('stacks a diff on the workspace and goes back to it, then to the agent', () => {
    const router = routed(AGENT, WORKSPACE, CHANGE)
    expect(router.current).toEqual(CHANGE)
    router.back()
    expect(router.current).toEqual(WORKSPACE)
    router.back()
    expect(router.current).toEqual(AGENT)
  })

  it('stacks a file on the workspace and goes back to it, then to the agent', () => {
    const router = routed(AGENT, TREE, FILE)
    expect(router.current).toEqual(FILE)
    router.back()
    expect(router.current).toEqual(TREE)
    router.back()
    expect(router.current).toEqual(AGENT)
  })

  it('swaps the tab in place, so one back leaves the workspace from either tab', () => {
    const router = routed(AGENT, WORKSPACE)
    router.retab('files')
    expect(router.current).toEqual(TREE)
    expect(router.below).toEqual(AGENT)
    router.retab('changes')
    expect(router.current).toEqual(WORKSPACE)
    expect(router.below).toEqual(AGENT)
    router.back()
    expect(router.current).toEqual(AGENT)
  })

  it('swaps the PR tab in place too, so one back leaves for the chat', () => {
    const router = routed(AGENT, WORKSPACE)
    router.retab('pr')
    expect(router.current).toEqual({ ...WORKSPACE, tab: 'pr' })
    expect(router.below).toEqual(AGENT)
    router.back()
    expect(router.current).toEqual(AGENT)
  })

  it('goes back from a diff to the Changes tab, and from a file to the Files tab it was opened on', () => {
    const router = routed(AGENT, WORKSPACE, CHANGE)
    router.back()
    expect(router.current).toEqual(WORKSPACE)
    router.retab('files')
    router.go(FILE)
    router.back()
    expect(router.current).toEqual(TREE)
  })

  it.each<[string, Route[], 'changes' | 'files']>([
    ['the tab already shown', [AGENT, WORKSPACE], 'changes'],
    ['an agent', [AGENT], 'files'],
    ['a diff', [AGENT, WORKSPACE, CHANGE], 'files'],
  ])('changes nothing on %s', (_, routes, tab) => {
    const router = routed(...routes)
    const top = router.current
    router.retab(tab)
    expect(router.current).toBe(top)
  })

  it.each<[string, Route[]]>([
    ['its Changes tab', [AGENT, WORKSPACE]],
    ['its Files tab', [AGENT, TREE]],
    ['a diff', [AGENT, WORKSPACE, CHANGE]],
    ['a file', [AGENT, TREE, FILE]],
    ['a whole file on a diff', [AGENT, WORKSPACE, CHANGE, WHOLE]],
  ])("is the workspace on its machine on %s, with the agent's chat under it", (_, routes) => {
    const router = routed(...routes)
    expect(router.workspace).toEqual<WorkspaceOf>(IN_WORKSPACE)
    expect(router.opened).toEqual({ machine: 1, pane: 7 })
  })

  it.each<[string, Route[]]>([
    ['the board', []],
    ['an agent', [AGENT]],
    ['Add machine over a file', [AGENT, TREE, FILE, ADD_MACHINE]],
  ])('is none on %s', (_, routes) => {
    expect(routed(...routes).workspace).toBeNull()
  })

  it('is none back on the agent', () => {
    const router = routed(AGENT, WORKSPACE, CHANGE)
    router.back()
    router.back()
    expect(router.workspace).toBeNull()
  })

  it('is no chat of its own', () => {
    expect(chatOf(WORKSPACE)).toBeNull()
    expect(chatOf(CHANGE)).toBeNull()
    expect(chatOf(FILE)).toBeNull()
  })
})

describe('Router, the issues of a project', () => {
  it('stacks an issue on its list and the start form on the issue, and goes back the same way', () => {
    const router = routed(START, ISSUES, ISSUE, ON_ISSUE)
    expect(router.current).toEqual(ON_ISSUE)
    router.back()
    expect(router.current).toEqual(ISSUE)
    router.back()
    expect(router.current).toEqual(ISSUES)
  })

  it('opens no chat nor workspace under the issues, which are no chat of their own', () => {
    const router = routed(START, ISSUES, ISSUE, ON_ISSUE)
    expect(router.opened).toBeNull()
    expect(router.workspace).toBeNull()
    expect(chatOf(ISSUES)).toBeNull()
    expect(chatOf(ISSUE)).toBeNull()
  })

  it('finds the list and the issue under the start form, the same routes each time, and nothing once they are gone', () => {
    const router = routed(START, ISSUES, ISSUE, ON_ISSUE)
    const list = router.latest('issues')
    expect(list).toEqual(ISSUES)
    expect(router.latest('issue')).toEqual(ISSUE)
    expect(router.latest('start')).toEqual(ON_ISSUE)
    router.back()
    expect(router.latest('issues')).toBe(list)
    router.settle(STARTING)
    expect(router.latest('issues')).toBeNull()
    expect(router.latest('issue')).toBeNull()
  })
})

describe('Router, starting from an agent', () => {
  const IN_WORKSPACE: Route = { name: 'start', machine: 1, workspace: 2 }

  it("stacks Start with the agent's workspace on its chat and goes back to the chat", () => {
    const router = routed(AGENT, IN_WORKSPACE)
    expect(router.current).toEqual({ name: 'start', machine: 1, workspace: 2 })
    expect(router.latest('start')).toBe(router.current)
    expect(router.below).toEqual(AGENT)
    router.back()
    expect(router.current).toEqual(AGENT)
    expect(router.opened).toEqual({ machine: 1, pane: 7 })
  })

  it('leaves only the agent it started on the base, so going back reaches the board', () => {
    const router = routed(AGENT, IN_WORKSPACE)
    const started = { name: 'agent', machine: 1, pane: 9, starting: true } as const
    router.settle(started)
    expect(router.below).toEqual(HOME)
    expect(router.opened).toEqual({ machine: 1, pane: 9 })
    expect(router.latest('start')).toBeNull()
  })
})

describe('Router, starting from a TODO item', () => {
  it('stacks Start with the prompt on the TODO list and goes back to the list', () => {
    const router = routed({ name: 'todo' }, { name: 'start', machine: 1, prompt: 'Clean the old worktrees' })
    expect(router.current).toEqual({ name: 'start', machine: 1, prompt: 'Clean the old worktrees' })
    expect(router.below).toEqual({ name: 'todo' })
    router.back()
    expect(router.current).toEqual({ name: 'todo' })
  })
})

describe('Router, the usage', () => {
  const USAGE = { name: 'usage' } as const

  it('stacks the usage on the board and goes back to it', () => {
    const router = routed(USAGE)
    expect(router.current).toEqual(USAGE)
    expect(router.below).toEqual(HOME)
    expect(router.opened).toBeNull()
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('takes the place of the detail in two panes', () => {
    const router = routed(AGENT)
    router.settle(USAGE)
    expect(router.current).toEqual(USAGE)
    expect(router.below).toEqual(HOME)
  })
})

describe('Router, the scheduled work', () => {
  const SCHEDULED = { name: 'scheduled' } as const
  const RUN = { name: 'scheduled-run', machine: 1, id: 37, label: 'Triage new issues' } as const

  it('settles over the board from wherever it is, and goes back to it', () => {
    const router = routed(AGENT)
    router.settle(SCHEDULED)
    expect(router.current).toEqual(SCHEDULED)
    expect(router.below).toEqual(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('opens a run over it and finds the run, then returns to the board with root', () => {
    const router = routed(SCHEDULED, RUN)
    expect(router.latest('scheduled-run')).toEqual(RUN)
    expect(router.below).toEqual(SCHEDULED)
    router.root()
    expect(router.current).toEqual(HOME)
    expect(router.latest('scheduled-run')).toBeNull()
  })
})

describe('Router.settle', () => {
  it('leaves only the started agent on the base, so going back reaches the board', () => {
    const router = routed(START, ISSUES, ISSUE, ON_ISSUE)
    router.settle(STARTING)
    expect(router.current).toEqual(STARTING)
    expect(router.below).toEqual(HOME)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('drops what sat between the base and the start form', () => {
    const router = routed(ADD_MACHINE, START, ISSUES, ISSUE, ON_ISSUE)
    router.settle(STARTING)
    router.back()
    expect(router.current).toEqual(HOME)
  })

  it('keeps the base it was on, and goes on top of it when nothing is above it', () => {
    const router = new Router(NO_MACHINES)
    router.settle(STARTING)
    expect(router.below).toEqual(NO_MACHINES)
    expect(router.current).toEqual(STARTING)
  })

  it("opens the started agent's chat", () => {
    const router = routed(START, ISSUES, ISSUE, ON_ISSUE)
    router.settle(STARTING)
    expect(router.opened).toEqual({ machine: 1, pane: 7 })
  })
})

describe('Router.closed', () => {
  const CHILD = { name: 'agent', machine: 1, pane: 8 } as const

  it.each<[string, Route[]]>([
    ['its screen', [AGENT]],
    ['its terminal over its screen', [AGENT, TERMINAL]],
    ["a child's screen over its parent's", [AGENT, CHILD]],
  ])('goes back to the board from %s once the agent closes', (_, routes) => {
    const router = routed(...routes)
    router.closed(1, [8, 7])
    expect(router.current).toEqual(HOME)
    expect(router.below).toBeNull()
    expect(router.opened).toBeNull()
  })

  it.each<[string, number, number[]]>([
    ['another agent closes', 1, [9]],
    ['an agent with its pane closes on another machine', 2, [7]],
  ])('stays when %s', (_, machine, panes) => {
    const router = routed(AGENT, TERMINAL)
    router.closed(machine, panes)
    expect(router.current).toEqual(TERMINAL)
    expect(router.below).toEqual(AGENT)
  })

  it('stays on what was opened over the agent, which is not its screen', () => {
    const router = routed(AGENT, WORKSPACE)
    router.closed(1, [7])
    expect(router.current).toEqual(WORKSPACE)
  })

  it('keeps the base it was on', () => {
    const router = new Router(NO_MACHINES)
    router.go(AGENT)
    router.closed(1, [7])
    expect(router.current).toEqual(NO_MACHINES)
  })
})

describe('Router.root', () => {
  it('leaves only the base, whatever sat over it', () => {
    const router = routed(AGENT, ADD_MACHINE)
    router.root()
    expect(router.current).toEqual(HOME)
    expect(router.below).toBeNull()
    expect(router.opened).toBeNull()
  })

  it('stays on the base when nothing is over it', () => {
    const router = new Router(NO_MACHINES)
    router.root()
    expect(router.current).toEqual(NO_MACHINES)
  })
})
