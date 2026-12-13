import { describe, expect, it } from 'vitest'
import type {
  AgentRow_Serialize,
  ConnectionView_Serialize,
  Kind,
  MachineView_Serialize,
  MissingView_Serialize,
} from './bindings'
import * as connection from './connection'

const error = (message: string) => ({ code: 'timeout' as const, message })

const RETRYING: ConnectionView_Serialize = { state: 'retrying', in_ms: 2000, error: error('timed out') }
const CONNECTED: ConnectionView_Serialize = { state: 'connected', route: 'ws://127.0.0.1:7000' }
const MISSING: ConnectionView_Serialize = {
  state: 'missing',
  missing: [
    { name: 'watch', kind: 'stream', reason: null, since: null },
    { name: 'input', kind: 'operation', reason: 'too old', since: null },
  ],
}
const lacks = (name: string, kind: Kind, since: string | null): MissingView_Serialize => ({
  name,
  kind,
  reason: null,
  since,
})
const LACKS_THE_CLI: ConnectionView_Serialize = {
  state: 'missing',
  missing: [lacks('app-routes', 'operation', '0.13.78'), lacks('cli-endpoint', 'feature', '0.13.78')],
}
const RUNNING: AgentRow_Serialize[] = [
  {
    boot: 'b1',
    pane: 31,
    status: 'working',
    agent: 'codex',
    since: null,
    parent: null,
    depth: 0,
    role: null,
    rank_status: 'working',
    pull_request: null,
    context: null,
    compacted: false,
    conversation: null,
    title: null,
    project_name: 'api',
    workspace_name: 'main',
    tab_name: 'shell',
    project: 2,
    workspace: 6,
    tab: 3,
    workspace_count: 1,
  },
]
const ON_FIRST = connection.screen({ machine: 1, connection: CONNECTED }, RUNNING)

describe('firstToConnect', () => {
  const machine = (id: number) => ({ id, name: `mac ${id}`, routes: [], last_route: null, demo: false })
  const IDLE = { machine: null, connection: { state: 'none' as const } }
  const listed = (active: number | null) => ({ machines: [machine(4), machine(2)], active })

  it('picks the saved active machine while none is connected', () => {
    expect(connection.firstToConnect(listed(2), IDLE)).toBe(2)
  })

  it('picks the first machine once the saved one is gone', () => {
    expect(connection.firstToConnect(listed(9), IDLE)).toBe(4)
  })

  it('picks the first machine while none was saved', () => {
    expect(connection.firstToConnect(listed(null), IDLE)).toBe(4)
  })

  it('picks nothing without machines', () => {
    expect(connection.firstToConnect({ machines: [], active: null }, IDLE)).toBeNull()
  })

  it('keeps the store already running', () => {
    expect(connection.firstToConnect(listed(4), { machine: 2, connection: CONNECTED })).toBeNull()
  })
})

describe('status', () => {
  const failing = (text: string, detail?: string): connection.Status =>
    detail === undefined ? { text, tone: 'failed', pulsing: false } : { text, detail, tone: 'failed', pulsing: false }

  it.each<[string, ConnectionView_Serialize, connection.Status]>([
    ['none', { state: 'none' }, failing('Not connected')],
    ['connecting', { state: 'connecting' }, { text: 'Connecting…', tone: 'working', pulsing: true }],
    ['connected', CONNECTED, { text: 'Connected · via 127.0.0.1:7000', tone: 'done', pulsing: false }],
    ['retrying', RETRYING, failing('Retrying in 2 s', 'timed out')],
    ['missing', MISSING, failing('Update cornercase on the machine', 'It lacks watch, input')],
    [
      'missing the /cli',
      LACKS_THE_CLI,
      failing('Update cornercase on the machine to 0.13.78 or later', 'It lacks app-routes, cli-endpoint'),
    ],
    [
      'not_paired',
      { state: 'not_paired' },
      failing('This machine no longer recognizes this phone', 'Scan its code again in Machines'),
    ],
    [
      'pair_again after a new certificate',
      { state: 'pair_again', error: { code: 'certificate_changed', message: 'the long reason' } },
      failing("This machine's certificate changed", 'Pair it again: scan its code in Machines'),
    ],
    [
      'pair_again after a pairing in clear',
      { state: 'pair_again', error: { code: 'unencrypted', message: 'the long reason' } },
      failing('This machine was paired without encryption', 'Pair it again: scan its code in Machines'),
    ],
    [
      'pair_again for another reason',
      { state: 'pair_again', error: error('the long reason') },
      failing('Pair this machine again', 'Pair it again: scan its code in Machines'),
    ],
    [
      'incompatible',
      { state: 'incompatible', error: error('too new') },
      failing('Incompatible with cornercase on the machine', 'too new'),
    ],
    ['offline', { state: 'offline' }, failing('No network')],
  ])('shows %s', (_, view, shown) => {
    expect(connection.status(view)).toEqual(shown)
  })

  it.each<[string, (string | null)[], string]>([
    ['the newest release', ['0.13.78', '0.14.2', '0.13.9'], ' to 0.14.2 or later'],
    ['a release by its numbers, not its text', ['0.9.1', '0.10.0'], ' to 0.10.0 or later'],
    ['the release of whatever has one', [null, '0.13.78'], ' to 0.13.78 or later'],
    ['no release when none is known', [null, null], ''],
  ])('names %s that brings what is missing', (_, releases, told) => {
    const missing = releases.map((since, at) => lacks(`op-${at}`, 'operation', since))
    expect(connection.status({ state: 'missing', missing }).text).toMatch(new RegExp(`machine${told}$`))
  })

  it('says connected by the route, never by the machine, since the bar names it', () => {
    expect(connection.status(CONNECTED).text).toBe('Connected · via 127.0.0.1:7000')
  })

  it('counts down while retrying', () => {
    expect(connection.status({ ...RETRYING, in_ms: 5000 }, 2500).text).toBe('Retrying in 3 s')
  })

  it('sends the user to scan the code again only when the machine no longer takes this phone', () => {
    const views: ConnectionView_Serialize[] = [CONNECTED, RETRYING, MISSING, { state: 'none' }, { state: 'offline' }]
    const told = (view: ConnectionView_Serialize) => {
      const shown = connection.status(view)
      return `${shown.text} ${shown.detail ?? ''}`
    }
    expect(views.map(told).filter((text) => /scan/i.test(text))).toEqual([])
    expect(connection.status({ state: 'not_paired' }).detail).toBe('Scan its code again in Machines')
  })

  it('says connected alone for a machine with no address', () => {
    expect(connection.status({ state: 'connected', route: '' })).toEqual({
      text: 'Connected',
      tone: 'done',
      pulsing: false,
    })
  })

  it('never shows an address for the demo while it connects or once connected', () => {
    const views: ConnectionView_Serialize[] = [{ state: 'connecting' }, { state: 'connected', route: '' }]
    const told = views.map((view) => connection.status(view).text)
    expect(told.filter((text) => /via|:\d/.test(text))).toEqual([])
  })
})

describe('heading', () => {
  it('shows a connected machine by its name alone', () => {
    expect(connection.heading(CONNECTED, 'MacBook')).toEqual({ title: 'MacBook', tone: 'done', pulsing: false })
  })

  it.each<[string, ConnectionView_Serialize, Partial<connection.Heading>]>([
    ['connecting', { state: 'connecting' }, { text: 'Connecting…', tone: 'working', pulsing: true }],
    ['offline', { state: 'offline' }, { text: 'No network', tone: 'failed', pulsing: false }],
    [
      'not paired',
      { state: 'not_paired' },
      { text: 'This machine no longer recognizes this phone', detail: 'Scan its code again in Machines' },
    ],
  ])('adds the state under the name while %s', (_, view, shown) => {
    expect(connection.heading(view, 'MacBook')).toMatchObject({ title: 'MacBook', ...shown })
  })

  it('counts down while retrying', () => {
    expect(connection.heading({ ...RETRYING, in_ms: 5000 }, 'MacBook', 2500).text).toBe('Retrying in 3 s')
  })

  it.each<[string, ConnectionView_Serialize, string]>([
    ['with no machine', { state: 'none' }, 'Not connected'],
    ['connected before the list is back', CONNECTED, 'Connected · via 127.0.0.1:7000'],
  ])('reads Machines and always the state %s', (_, view, text) => {
    expect(connection.heading(view, '')).toMatchObject({ title: 'Machines', text })
  })
})

describe('onTheBar', () => {
  const listed = (id: number, name: string, demo: boolean): MachineView_Serialize => ({
    id,
    name,
    routes: [],
    last_route: null,
    demo,
  })
  const MACHINES = [listed(1, 'MacBook', false), listed(4294967295, 'Demo machine', true)]

  it.each<[string, number | null, { name: string; demo: boolean }]>([
    ['the demo with its label', 4294967295, { name: 'Demo machine', demo: true }],
    ['a machine with no label', 1, { name: 'MacBook', demo: false }],
    ['nothing while no machine is active', null, { name: '', demo: false }],
    ['nothing for a machine no longer listed', 7, { name: '', demo: false }],
  ])('shows %s', (_, id, shown) => {
    expect(connection.onTheBar(MACHINES, id)).toEqual(shown)
  })
})

describe('pairedName', () => {
  it.each<[string, { name: string; demo: boolean }, string | null]>([
    ['the name of a machine', { name: 'MacBook', demo: false }, 'MacBook'],
    ['nothing for the demo', { name: 'Demo machine', demo: true }, null],
    ['nothing while the name is not known', { name: '', demo: false }, null],
  ])('gives %s', (_, shown, name) => {
    expect(connection.pairedName(shown)).toBe(name)
  })
})

describe('tells', () => {
  it.each<[ConnectionView_Serialize, boolean]>([
    [CONNECTED, false],
    [{ state: 'connecting' }, true],
    [{ state: 'offline' }, true],
    [{ state: 'none' }, true],
    [RETRYING, true],
    [MISSING, true],
  ])('has something to tell while $state: %s', (shown, telling) => {
    expect(connection.tells(shown, false)).toBe(telling)
  })

  it('has the demo to leave, even connected', () => {
    expect(connection.tells(CONNECTED, true)).toBe(true)
  })
})

describe('routeAddress', () => {
  it.each([
    ['ws://192.168.1.20:7000/', '192.168.1.20:7000'],
    ['wss://mac.tail1234.ts.net:7443/cli', 'mac.tail1234.ts.net:7443'],
    ['wss://mac.local/', 'mac.local'],
    ['ws://[fe80::1]:7000/', '[fe80::1]:7000'],
    ['not a route?code=c0de', 'not a route'],
  ])('shows %s as %s', (route, address) => {
    expect(connection.routeAddress(route)).toBe(address)
  })
})

describe('retryLeft', () => {
  it.each([
    [1001, 0, 2],
    [1000, 0, 1],
    [4000, 1500, 3],
    [4000, 4000, 1],
    [4000, 9000, 1],
  ])('waits %d ms after %d ms gone as %d s', (in_ms, gone, left) => {
    expect(connection.retryLeft(in_ms, gone)).toBe(left)
  })
})

describe('screen', () => {
  it('starts from the state and the agents the commands return', () => {
    expect(ON_FIRST).toEqual({ machine: 1, connection: CONNECTED, agents: RUNNING })
  })

  it('starts connecting to a machine without agents', () => {
    expect(connection.connecting(2)).toEqual({ machine: 2, connection: { state: 'connecting' }, agents: null })
  })
})

describe('apply', () => {
  it('takes the connection of the active machine', () => {
    expect(connection.apply(ON_FIRST, { machine: 1, connection: RETRYING })).toEqual({ ...ON_FIRST, connection: RETRYING })
  })

  it('takes the agents of the active machine', () => {
    const later = [{ ...RUNNING[0], status: 'waiting' }]
    expect(connection.apply(ON_FIRST, { machine: 1, agents: later })).toEqual({ ...ON_FIRST, agents: later })
  })

  it('empties the agents when the server restarts', () => {
    expect(connection.apply(ON_FIRST, { machine: 1, agents: null }).agents).toBeNull()
  })

  it.each([
    ['a connection', { machine: 2, connection: RETRYING }],
    ['its agents', { machine: 2, agents: [] }],
  ])('drops %s from a store already let go', (_, event) => {
    expect(connection.apply(ON_FIRST, event)).toBe(ON_FIRST)
  })

  it('forgets the machine and its agents when it is removed', () => {
    expect(connection.apply(ON_FIRST, { machine: 1, connection: { state: 'none' } })).toEqual({
      machine: null,
      connection: { state: 'none' },
      agents: null,
    })
  })

  it('drops every event while no machine is active', () => {
    const idle = connection.screen({ machine: null, connection: { state: 'none' } }, null)
    expect(connection.apply(idle, { machine: 1, connection: CONNECTED })).toBe(idle)
  })
})
