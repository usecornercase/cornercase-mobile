import type { AccountUsage_Serialize as AccountUsage, When } from './bindings'
import { stamp } from './scheduled'

export type Moment = 'in-2h' | 'tonight' | 'reset' | 'free' | 'pick'

export type Kind = 'agent' | 'issue' | 'flow'

export type Chip = { id: Moment; label: string; usable: boolean }

export type Picked = { moment: Moment; repeat: boolean; at: string; clock: string }

export const DATE_EMPTY = 'Choose a date and a time'
export const CLOCK_EMPTY = 'Choose a time'
export const TIME_PAST = 'Choose a time in the future'

const MINUTE_MS = 60_000
const HOUR = 60
const DAY = 24 * HOUR
const TWO_HOURS_MS = 2 * HOUR * MINUTE_MS
const NIGHT = 22
const RESET_LIMIT = 'session (5h)'
const CLOCK = /^(\d{2}):(\d{2})/
const MOMENTS: Moment[] = ['in-2h', 'tonight', 'reset', 'free', 'pick']
const FREE_HINT = 'Starts when a machine has the memory it needs, in its turn.'
const FLOW_HINT = ' A flow cannot be scheduled for a time.'

type Rule = {
  label: (repeat: boolean, now: number) => string
  usable: (kind: Kind, repeat: boolean) => boolean
  when: (picked: Picked, now: number) => When | null
  hint: (picked: Picked, usage: AccountUsage[], now: number) => string
}

const timed = (kind: Kind) => kind !== 'flow'

const at = (text: string): When => ({ kind: 'at', at: text })

const every = (text: string): When => ({ kind: 'every', every: text })

const minutesTo = (target: number, now: number) => Math.ceil((target - now) / MINUTE_MS)

const inMinutes = (target: number, now: number) => {
  const minutes = minutesTo(target, now)
  return Number.isNaN(minutes) || minutes < 1 ? null : minutes
}

const delay = (minutes: number | null) => (minutes === null ? null : at(`in ${minutes}m`))

const nightOf = (now: number, ahead: number) => {
  const today = new Date(now)
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead, NIGHT, 0).getTime()
}

const pastNight = (now: number) => nightOf(now, 0) <= now

const nextNight = (now: number) => nightOf(now, pastNight(now) ? 1 : 0)

const clockOf = (clock: string) => {
  const read = CLOCK.exec(clock)
  return read === null ? null : `${read[1]}:${read[2]}`
}

const pickedAt = (picked: Picked) => (picked.at === '' ? Number.NaN : new Date(picked.at).getTime())

const partsOf = (minutes: number): [number, string][] =>
  minutes >= DAY
    ? [[Math.floor(minutes / DAY), 'd'], [Math.floor((minutes % DAY) / HOUR), 'h']]
    : [[Math.floor(minutes / HOUR), 'h'], [minutes % HOUR, 'min']]

export const span = (minutes: number) =>
  partsOf(minutes)
    .filter(([count]) => count > 0)
    .map(([count, unit]) => `${count} ${unit}`)
    .join(' ')

const startsAt = (millis: number, now: number) => {
  const { day, time } = stamp(millis, now)
  const on: Record<string, string> = { Today: '', Tomorrow: 'tomorrow ' }
  return `${on[day] ?? `on ${day} `}at ${time}`
}

const startsIn = (minutes: number | null, empty: string) => (minutes === null ? empty : `Starts in ${span(minutes)}.`)

const resetOf = (usage: AccountUsage[], now: number) => {
  const own = usage.find((row) => row.agent === 'claude' && row.account === '')
  const resets = own?.limits.find((limit) => limit.label === RESET_LIMIT)?.resets_at
  return resets === null || resets === undefined ? null : inMinutes(Date.parse(resets), now)
}

const resetHint = (usage: AccountUsage[], now: number) => {
  const minutes = resetOf(usage, now)
  return minutes === null ? "Starts when Claude's 5 h window resets." : `Claude's 5 h window resets in ${span(minutes)}.`
}

const onTheMachine = (clock: string) => `Every day at ${clock}, on the machine's clock.`

const RULES: Record<Moment, Rule> = {
  'in-2h': {
    label: (repeat) => (repeat ? 'Every 2 h' : 'In 2 h'),
    usable: timed,
    when: (picked) => (picked.repeat ? every('2h') : at('in 2h')),
    hint: (picked, _, now) => {
      const first = startsAt(now + TWO_HOURS_MS, now)
      return picked.repeat ? `Every 2 hours, first ${first}.` : `Starts ${first}.`
    },
  },
  tonight: {
    label: (repeat, now) => (repeat ? 'Every day 22:00' : `${pastNight(now) ? 'Tomorrow' : 'Tonight'} 22:00`),
    usable: timed,
    when: (picked, now) => (picked.repeat ? every('day 22:00') : delay(inMinutes(nextNight(now), now))),
    hint: (picked, _, now) => (picked.repeat ? onTheMachine('22:00') : startsIn(inMinutes(nextNight(now), now), '')),
  },
  reset: {
    label: () => 'When Claude resets',
    usable: (kind, repeat) => timed(kind) && !repeat,
    when: (picked) => (picked.repeat ? null : at('claude reset')),
    hint: (_, usage, now) => resetHint(usage, now),
  },
  free: {
    label: () => 'When a machine is free',
    usable: (_, repeat) => !repeat,
    when: (picked) => (picked.repeat ? null : { kind: 'free' }),
    hint: () => FREE_HINT,
  },
  pick: {
    label: () => 'Pick a time…',
    usable: timed,
    when: (picked, now) => {
      const clock = clockOf(picked.clock)
      if (picked.repeat) {
        return clock === null ? null : every(`day ${clock}`)
      }
      return delay(inMinutes(pickedAt(picked), now))
    },
    hint: (picked, _, now) => {
      const clock = clockOf(picked.clock)
      if (picked.repeat) {
        return clock === null ? 'Choose a time.' : onTheMachine(clock)
      }
      const target = pickedAt(picked)
      return Number.isNaN(target) ? 'Choose a date and a time.' : startsIn(inMinutes(target, now), 'That time has passed.')
    },
  },
}

export const chips = (kind: Kind, repeat: boolean, now: number): Chip[] =>
  MOMENTS.map((id) => ({ id, label: RULES[id].label(repeat, now), usable: RULES[id].usable(kind, repeat) }))

export const chosen = (listed: Chip[], moment: Moment): Moment | null => {
  const usable = listed.filter((chip) => chip.usable)
  return usable.some((chip) => chip.id === moment) ? moment : (usable[0]?.id ?? null)
}

export const whenOf = (picked: Picked, now: number): When | null => RULES[picked.moment].when(picked, now)

export const whenError = (picked: Picked, now: number): string | null => {
  if (picked.moment !== 'pick' || whenOf(picked, now) !== null) {
    return null
  }
  if (picked.repeat) {
    return CLOCK_EMPTY
  }
  return Number.isNaN(pickedAt(picked)) ? DATE_EMPTY : TIME_PAST
}

export const hint = (picked: Picked, kind: Kind, usage: AccountUsage[], now: number) => {
  const said = RULES[picked.moment].hint(picked, usage, now)
  return kind === 'flow' && picked.moment === 'free' ? `${said}${FLOW_HINT}` : said
}

export const buttonWords = (later: boolean, sending: boolean) => {
  const [idle, busy] = later ? ['Schedule', 'Scheduling…'] : ['Start', 'Starting…']
  return sending ? busy : idle
}
