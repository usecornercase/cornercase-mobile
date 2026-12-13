import type {
  AccountUsage_Serialize as AccountUsage,
  Limit_Serialize as Limit,
  MachineUsage_Serialize as MachineUsage,
} from './bindings'
import { elapsed } from './board'

export type Severity = Limit['severity']

export type UsageTone = 'done' | 'waiting' | 'failed'

export type FooterLine = {
  key: string
  name: string
  active: boolean
  percent: number
  label: string
  severity: Severity
}

export type MachineNote = { beside: string; under: string | null; hidden: boolean }

export type Share = { percent: number; of: string; severity: Severity }

export type StartNote = { name: string; shares: Share[]; others: { name: string; share: Share }[] }

export const NEAR = 80

const MINUTES_IN_HOUR = 60
const MINUTES_IN_DAY = 1_440
const MINUTE = 60_000
const SESSION = /^session \((\d+)h\)$/
const NOT_SEEN = 'not seen yet'
const TONES: Record<Severity, UsageTone> = { normal: 'done', warning: 'waiting', critical: 'failed' }

export const near = (percent: number) => percent >= NEAR

export const severityTone = (severity: Severity) => TONES[severity]

export const closest = (account: AccountUsage): Limit | null =>
  account.limits.reduce<Limit | null>((best, limit) => (best === null || limit.percent > best.percent ? limit : best), null)

export const shortLabel = (label: string) => {
  const session = SESSION.exec(label)
  return session === null ? label : `${session[1]} h`
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

const labelled = (name: string, label: string) => (label === '' ? name : `${name} · ${label}`)

export const footerName = (account: AccountUsage) => labelled(capital(account.agent), account.label)

export const cardName = (account: AccountUsage) => labelled(account.title, account.label)

const footerLine = (account: AccountUsage): FooterLine[] => {
  const limit = closest(account)
  if (limit === null) {
    return []
  }
  const { percent, severity } = limit
  const key = `${account.agent}/${account.account}`
  return [{ key, name: footerName(account), active: account.active, percent, label: shortLabel(limit.label), severity }]
}

export const footerLines = (accounts: AccountUsage[]) => accounts.flatMap(footerLine)

export const highest = (lines: FooterLine[]): FooterLine | null =>
  lines.reduce<FooterLine | null>((best, line) => (best === null || line.percent > best.percent ? line : best), null)

const countdown = (minutes: number) => {
  const [days, hours, left] = [
    Math.floor(minutes / MINUTES_IN_DAY),
    Math.floor(minutes / MINUTES_IN_HOUR) % 24,
    minutes % MINUTES_IN_HOUR,
  ]
  if (days > 0) {
    return `${days}d ${hours}h`
  }
  return hours > 0 ? `${hours}h ${left}m` : `${left}m`
}

export const resets = (resetsAt: string | null, now: number) => {
  const at = Date.parse(resetsAt ?? '')
  return Number.isNaN(at) ? '' : `resets in ${countdown(Math.ceil(Math.max(0, at - now) / MINUTE))}`
}

export const ago = (readAt: string | null, now: number) => {
  const span = elapsed(readAt, now)
  if (span === '') {
    return ''
  }
  return span === 'now' ? 'just now' : `${span} ago`
}

const seen = (machine: MachineUsage, now: number) => {
  const when = ago(machine.seen, now)
  return when === '' ? NOT_SEEN : `seen ${when}`
}

const under = (machine: MachineUsage, now: number) => {
  if (machine.read_at === null) {
    return machine.error ?? NOT_SEEN
  }
  if (machine.state === 'linked' && machine.error !== null) {
    return `${machine.error} · numbers read ${ago(machine.read_at, now)}`
  }
  return null
}

export const machineNote = (machine: MachineUsage, now: number): MachineNote => ({
  beside: machine.state === 'linked' ? '' : seen(machine, now),
  under: under(machine, now),
  hidden: machine.read_at === null,
})

export const listed = (words: string[]) => {
  const first = words.slice(0, -1)
  const last = words.at(-1) ?? ''
  return first.length === 0 ? last : `${first.join(', ')} and ${last}`
}

export const asked = (accounts: AccountUsage[]) => listed([...new Set(accounts.map((account) => account.agent))])

const shareOf = (limit: Limit): Share => {
  const short = shortLabel(limit.label)
  return { percent: limit.percent, of: short === limit.label ? `the ${limit.label}` : short, severity: limit.severity }
}

const nameOf = (account: AccountUsage) => account.label || account.title

const nearOther = (account: AccountUsage) => {
  const limit = closest(account)
  if (limit === null || limit.severity === 'normal') {
    return []
  }
  const share = { percent: limit.percent, of: shortLabel(limit.label), severity: limit.severity }
  return [{ name: nameOf(account), share }]
}

export const startNote = (accounts: AccountUsage[], agent: string, chosen: string): StartNote | null => {
  const mine = accounts.filter((account) => account.agent === agent)
  const picked = mine.find((account) => account.account === chosen)
  const shares = picked?.limits.map(shareOf) ?? []
  const others = mine.filter((account) => account !== picked).flatMap(nearOther)
  if (shares.length === 0 && others.length === 0) {
    return null
  }
  return { name: picked === undefined ? '' : nameOf(picked), shares, others }
}
