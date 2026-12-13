import type {
  AgentRow_Serialize as AgentRow,
  Pull_Serialize as Pull,
  Scheduled_Serialize as Entry,
  Shown_Serialize as Shown,
} from './bindings'
import { statusName } from './board'

export type { Entry }

export type Sections = { failed: Entry[]; next: Entry[]; routines: Entry[]; started: Entry[] }

export type Stamp = { day: string; time: string }

export type StartedState = { status: string; text: string }

const SECOND = 1000

const DAY = 86_400_000

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const NEAR: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' }

const WEEKDAYS = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday) (.+)$/

const UNITS: Record<string, [string, string]> = { d: ['day', 'days'], w: ['week', 'weeks'] }

const SUFFIXES: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' }

const FREE = 'When a machine is free'

const STARTED = ['started', 'kept', 'removed']

const WAITS = ['pending', 'starting']

const failedState = (entry: Entry) => entry.state === 'failed' || entry.state === 'missed'

export const whenOf = (entry: Entry) => (entry.started ?? entry.at) * SECOND

const later = (one: Entry, other: Entry) =>
  whenOf(one) > whenOf(other) || (whenOf(one) === whenOf(other) && one.id > other.id)

const latestRun = (entry: Entry, entries: Entry[]) =>
  !entries.some((other) => other.id !== entry.id && other.routine === entry.routine && later(other, entry))

const standing = (entry: Entry, entries: Entry[]) => entry.routine === null || latestRun(entry, entries)

const newestFirst = (one: Entry, other: Entry) => whenOf(other) - whenOf(one) || other.id - one.id

export const failing = (entries: Entry[]): Entry[] =>
  entries.filter((entry) => entry.repeat === null && failedState(entry) && standing(entry, entries)).sort(newestFirst)

const roomy = (entry: Entry) => entry.waits && entry.state === 'pending'

const inLine = (entry: Entry) => entry.position ?? Number.MAX_SAFE_INTEGER

const byLine = (one: Entry, other: Entry) => inLine(one) - inLine(other) || one.id - other.id

const byTime = (one: Entry, other: Entry) => one.at - other.at || one.id - other.id

const waiting = (entries: Entry[]) => {
  const next = entries.filter((entry) => entry.repeat === null && WAITS.includes(entry.state))
  const timed = next.filter((entry) => !roomy(entry)).sort(byTime)
  return [...timed, ...next.filter(roomy).sort(byLine)]
}

const byNext = (one: Entry, other: Entry) =>
  Number(one.paused) - Number(other.paused) || (one.next ?? one.at) - (other.next ?? other.at) || one.id - other.id

const dayOf = (millis: number) => {
  const date = new Date(millis)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export const daysFrom = (millis: number, now: number) => Math.round((dayOf(millis) - dayOf(now)) / DAY)

const startedToday = (entry: Entry, now: number) =>
  entry.repeat === null && STARTED.includes(entry.state) && daysFrom(whenOf(entry), now) === 0

export const sections = (entries: Entry[], now: number): Sections => ({
  failed: failing(entries),
  next: waiting(entries),
  routines: entries.filter((entry) => entry.repeat !== null).sort(byNext),
  started: entries.filter((entry) => startedToday(entry, now)).sort(newestFirst),
})

export const runs = (entry: Entry, entries: Entry[]): number | null => {
  if (!failedState(entry)) {
    return null
  }
  if (entry.routine === null) {
    return entry.id
  }
  return entries.some((other) => other.id === entry.routine && other.repeat !== null) ? entry.routine : null
}

const padded = (value: number) => String(value).padStart(2, '0')

export const stamp = (millis: number, now: number): Stamp => {
  const date = new Date(millis)
  const day = NEAR[daysFrom(millis, now)] ?? `${MONTHS[date.getMonth()]} ${date.getDate()}`
  return { day, time: `${padded(date.getHours())}:${padded(date.getMinutes())}` }
}

const whenText = (millis: number, now: number) => {
  const { day, time } = stamp(millis, now)
  return day === 'Today' ? time : `${day} ${time}`
}

const reasonOf = (entry: Entry) => entry.reason ?? (entry.state === 'missed' ? 'missed' : null)

export const failedLine = (entry: Entry, now: number) =>
  [entry.project, whenText(whenOf(entry), now), reasonOf(entry)].filter((part) => part !== null).join(' · ')

export const boardLine = (entry: Entry, now: number) => {
  const { day, time } = stamp(whenOf(entry), now)
  const verb = entry.state === 'missed' ? 'missed' : 'failed'
  return `Scheduled · ${verb} ${day === 'Today' ? `at ${time}` : `${day} ${time}`}`
}

export const ordinal = (position: number) => {
  const teen = position % 100 >= 11 && position % 100 <= 13
  return `${position}${(teen ? undefined : SUFFIXES[position % 10]) ?? 'th'}`
}

const timeText = (seconds: number, now: number) => {
  const { day, time } = stamp(seconds * SECOND, now)
  return [day, time]
}

export const nextText = (entry: Entry, now: number): string[] => {
  if (entry.state === 'starting') {
    return ['Starting…']
  }
  if (entry.waits) {
    return [entry.position === null ? FREE : `${FREE} · ${ordinal(entry.position)}`]
  }
  return timeText(entry.at, now)
}

export const routineText = (entry: Entry, now: number): string[] =>
  entry.paused ? ['Paused'] : timeText(entry.next ?? entry.at, now)

export const nextRun = (entry: Entry, now: number) =>
  entry.paused ? 'Paused' : `Next run ${routineText(entry, now).join(' ')}`

const every = (count: string, [one, many]: [string, string]) => (count === '1' ? `every ${one}` : `every ${count} ${many}`)

const REPEATS: [RegExp, (...parts: string[]) => string][] = [
  [/^(\d+)m$/, (count) => `every ${count} min`],
  [/^(\d+)h$/, (count) => `every ${count} h`],
  [/^(\d+)([dw]) (.+)$/, (count, unit, clock) => `${every(count, UNITS[unit])} ${clock}`],
  [/^day (.+)$/, (clock) => `daily ${clock}`],
  [/^weekday (.+)$/, (clock) => `weekdays ${clock}`],
  [WEEKDAYS, (day, clock) => `${day[0].toUpperCase()}${day.slice(1)}s ${clock}`],
]

export const repeatWords = (repeat: string) => {
  for (const [pattern, words] of REPEATS) {
    const parts = pattern.exec(repeat)
    if (parts !== null) {
      return words(...parts.slice(1))
    }
  }
  return repeat
}

export const routineLine = (entry: Entry) => `${entry.project} · ${repeatWords(entry.repeat ?? '')}`

export const subject = (entry: Entry) => `${entry.project} · ${entry.flow ?? entry.agent}`

const boardState = (entry: Entry, agents: AgentRow[]): StartedState | null => {
  const row = entry.pane === null ? undefined : agents.find((agent) => agent.pane === entry.pane)
  return row === undefined ? null : { status: row.status ?? 'idle', text: statusName(row.status).toLowerCase() }
}

const ranState = (entry: Entry): StartedState => {
  if (entry.unsent) {
    return { status: 'waiting', text: 'prompt not taken' }
  }
  if (entry.state === 'kept') {
    return { status: 'waiting', text: entry.reason === null ? 'kept' : `kept: ${entry.reason}` }
  }
  if (entry.state === 'removed') {
    return { status: 'done', text: 'finished, workspace removed' }
  }
  return { status: 'idle', text: entry.machine === null ? 'agent closed' : `on ${entry.machine}` }
}

export const startedState = (entry: Entry, agents: AgentRow[]): StartedState =>
  boardState(entry, agents) ?? ranState(entry)

export const startedLine = (entry: Entry, agents: AgentRow[], now: number) =>
  `${whenText(whenOf(entry), now)} · ${startedState(entry, agents).text}`

export const failedText = (count: number) => `${count} failed`

const pullText = (pull: Pull) => `Pull request #${pull.number} ${pull.title} · ${pull.state}`

export const runFacts = (shown: Shown, now: number): string[] => {
  const result = shown.result
  const facts = [
    shown.started === null ? null : `Started ${whenText(shown.started * SECOND, now)}`,
    result?.agent == null ? null : `Agent ${result.agent}`,
    result?.branch == null ? null : `Branch ${result.branch}`,
    result?.pull_request == null ? null : pullText(result.pull_request),
  ]
  return facts.filter((fact) => fact !== null)
}
