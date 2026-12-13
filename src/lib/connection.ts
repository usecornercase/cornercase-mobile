import type {
  AgentRow_Serialize,
  CommandError,
  AgentsChanged_Serialize,
  ConnectionChanged_Serialize,
  ConnectionState_Serialize,
  ConnectionView_Serialize,
  ErrorCode,
  MachineList_Serialize,
  MachineView_Serialize,
  MissingView_Serialize,
} from './bindings'

export type Screen = {
  machine: number | null
  connection: ConnectionView_Serialize
  agents: AgentRow_Serialize[] | null
}

export type Changed = ConnectionChanged_Serialize | AgentsChanged_Serialize

export const screen = (state: ConnectionState_Serialize, agents: AgentRow_Serialize[] | null): Screen => ({
  ...state,
  agents,
})

export const connecting = (machine: number): Screen => ({
  machine,
  connection: { state: 'connecting' },
  agents: null,
})

export const apply = (current: Screen, event: Changed): Screen => {
  if (event.machine !== current.machine) {
    return current
  }
  if ('agents' in event) {
    return { ...current, agents: event.agents }
  }
  if (event.connection.state === 'none') {
    return { machine: null, connection: event.connection, agents: null }
  }
  return { ...current, connection: event.connection }
}

export const firstToConnect = ({ machines, active }: MachineList_Serialize, state: ConnectionState_Serialize) => {
  if (state.machine !== null) {
    return null
  }
  return machines.some((machine) => machine.id === active) ? active : (machines[0]?.id ?? null)
}

const seconds = (ms: number) => Math.ceil(ms / 1000)

export type Tone = 'working' | 'done' | 'failed' | 'quiet'

export type Status = { text: string; detail?: string; tone: Tone; pulsing: boolean }

const parsed = (route: string) => {
  try {
    return new URL(route)
  } catch {
    return null
  }
}

export const routeAddress = (route: string) => parsed(route)?.host || route.replace(/\?.*$/s, '')

export const retryLeft = (in_ms: number, elapsed: number) => Math.max(1, seconds(in_ms - elapsed))

export const via = (route: string) => (route === '' ? '' : `via ${routeAddress(route)}`)

export const tells = (connection: ConnectionView_Serialize, demo: boolean) => demo || connection.state !== 'connected'

export const spaced = (separator: string, ...parts: string[]) => parts.filter((part) => part !== '').join(separator)

type Shown = { name: string; demo: boolean }

export const onTheBar = (machines: MachineView_Serialize[], id: number | null): Shown => {
  const machine = machines.find((listed) => listed.id === id)
  return { name: machine?.name ?? '', demo: machine?.demo ?? false }
}

export const pairedName = (shown: Shown): string | null => (shown.demo || shown.name === '' ? null : shown.name)

const failed = (text: string, detail?: string): Status =>
  detail === undefined ? { text, tone: 'failed', pulsing: false } : { text, detail, tone: 'failed', pulsing: false }

const release = (version: string) => version.split('.').map(Number)

const later = (one: string, other: string) => {
  const [mine, theirs] = [release(one), release(other)]
  const differs = mine.findIndex((part, at) => part !== (theirs[at] ?? 0))
  return differs === -1 ? false : mine[differs] > (theirs[differs] ?? 0)
}

const newest = (missing: MissingView_Serialize[]) =>
  missing.reduce<string | null>(
    (found, { since }) => (since !== null && (found === null || later(since, found)) ? since : found),
    null,
  )

type Told = { text: string; detail?: string }

const SCAN_AGAIN = 'Scan its code again in Machines'

const PAIR_AGAIN = 'Pair it again: scan its code in Machines'

const UNPAIRED: Partial<Record<ErrorCode, string>> = {
  certificate_changed: "This machine's certificate changed",
  unencrypted: 'This machine was paired without encryption',
}

const pairAgain = (error: CommandError): Told => ({
  text: UNPAIRED[error.code] ?? 'Pair this machine again',
  detail: PAIR_AGAIN,
})

const lacking = (missing: MissingView_Serialize[]): Told => {
  const since = newest(missing)
  const names = missing.map(({ name }) => name).join(', ')
  return {
    text: `Update cornercase on the machine${since === null ? '' : ` to ${since} or later`}`,
    detail: `It lacks ${names}`,
  }
}

type Failed = Exclude<ConnectionView_Serialize, { state: 'connecting' | 'connected' | 'retrying' }>

const failure = (connection: Failed): Told => {
  switch (connection.state) {
    case 'none':
      return { text: 'Not connected' }
    case 'missing':
      return lacking(connection.missing)
    case 'not_paired':
      return { text: 'This machine no longer recognizes this phone', detail: SCAN_AGAIN }
    case 'pair_again':
      return pairAgain(connection.error)
    case 'incompatible':
      return { text: 'Incompatible with cornercase on the machine', detail: connection.error.message }
    case 'offline':
      return { text: 'No network' }
  }
}

export const status = (connection: ConnectionView_Serialize, elapsed = 0): Status => {
  switch (connection.state) {
    case 'connecting':
      return { text: 'Connecting…', tone: 'working', pulsing: true }
    case 'connected':
      return { text: spaced(' · ', 'Connected', via(connection.route)), tone: 'done', pulsing: false }
    case 'retrying':
      return failed(`Retrying in ${retryLeft(connection.in_ms, elapsed)} s`, connection.error.message)
    default: {
      const told = failure(connection)
      return failed(told.text, told.detail)
    }
  }
}

export type Heading = { title: string; text?: string; detail?: string; tone: Tone; pulsing: boolean }

export const heading = (connection: ConnectionView_Serialize, machineName: string, elapsed = 0): Heading => {
  const { text, ...rest } = status(connection, elapsed)
  const title = machineName === '' ? 'Machines' : machineName
  return connection.state === 'connected' && machineName !== '' ? { title, ...rest } : { title, text, ...rest }
}
