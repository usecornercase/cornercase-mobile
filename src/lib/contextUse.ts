import type {
  AgentRow_Serialize as AgentRow,
  ContextBreakdown_Serialize as ContextBreakdown,
  ContextServer_Serialize as ContextServer,
  ContextUse_Serialize as ContextUse,
  Severity,
} from './bindings'
import { ago } from './pullRequest'
import { severityTone } from './usage'

export type ContextChip = { value: string; severity: Severity; spoken: string }

export type ContextLine = { percent: number; text: string; severity: 'warning' | 'critical'; spoken: string }

export type CategoryRow = { name: string; tokens: string; share: string; quiet: boolean }

const WARNING_FROM = 75
const CRITICAL_FROM = 90
const THOUSAND = 1_000
const MILLION = 1_000_000
const DEFERRED = / \(deferred\)$/
const QUIET_BY_KIND = new Map([
  ['used', false],
  ['free', true],
  ['buffer', true],
])

export const severity = (percent: number): Severity => {
  if (percent >= CRITICAL_FROM) return 'critical'
  return percent >= WARNING_FROM ? 'warning' : 'normal'
}

export const meterTone = (percent: number) => {
  const level = severity(percent)
  return level === 'normal' ? 'accent' : severityTone(level)
}

export const contextChip = (row: Pick<AgentRow, 'context' | 'compacted'>): ContextChip | null => {
  if (row.context !== null) {
    return { value: `${row.context}%`, severity: severity(row.context), spoken: `Context ${row.context}% used` }
  }
  return row.compacted ? { value: 'compacted', severity: 'normal', spoken: 'Context compacted' } : null
}

export const contextLine = (row: Pick<AgentRow, 'context'>): ContextLine | null => {
  if (row.context === null) return null
  const level = severity(row.context)
  if (level === 'normal') return null
  const text = `Context ${row.context}%`
  return { percent: row.context, text, severity: level, spoken: `${text} used, near its end` }
}

const scaled = (count: number): [number, string] | null => {
  if (count >= MILLION) return [count / MILLION, 'M']
  if (count >= THOUSAND) return [count / THOUSAND, 'k']
  return null
}

export const tokens = (count: number) => {
  const scale = scaled(count)
  if (scale === null) return String(count)
  const text = scale[0].toFixed(1)
  return `${text.endsWith('.0') ? text.slice(0, -2) : text}${scale[1]}`
}

export const share = (count: number, max: number) => `${((count * 100) / Math.max(max, 1)).toFixed(1)}%`

export const headline = (use: ContextUse) => {
  const title = use.title ?? 'Agent'
  return use.model === null ? title : `${title} · ${use.model}`
}

export const total = (use: ContextUse): string | null => {
  const breakdown = use.breakdown
  if (breakdown !== null) {
    return `${tokens(breakdown.total_tokens)} of ${tokens(breakdown.max_tokens)} tokens · ${breakdown.percent}%`
  }
  if (use.percent !== null) return `${use.percent}% of its window used`
  return use.compacted ? 'Compacted' : null
}

export const filled = (use: ContextUse): number | null => use.breakdown?.percent ?? use.percent

export const categoryRows = (breakdown: ContextBreakdown): CategoryRow[] =>
  breakdown.categories.flatMap((category) => {
    const quiet = QUIET_BY_KIND.get(category.kind)
    if (quiet === undefined) return []
    const counted = tokens(category.tokens)
    return [{ name: category.name, tokens: counted, share: share(category.tokens, breakdown.max_tokens), quiet }]
  })

export const notLoaded = (breakdown: ContextBreakdown): string | null => {
  const deferred = breakdown.categories.filter((category) => category.kind === 'deferred')
  if (deferred.length === 0) return null
  const named = deferred.map((category) => `${category.name.replace(DEFERRED, '')} ${tokens(category.tokens)}`)
  return `Not loaded: ${named.join(' · ')}`
}

export const fileName = (path: string) => {
  const segments = path.split('/').filter((segment) => segment !== '')
  return segments.length > 2 ? `…/${segments.slice(-2).join('/')}` : path
}

export const serverLine = (server: ContextServer) => `${server.name} · ${server.loaded} of ${server.tools} loaded`

export const footnote = (readAt: number | null, loading: boolean, now: number) => {
  if (readAt === null) return loading ? 'Asking the agent…' : ''
  const read = `Read ${ago(readAt, now)}`
  return loading ? `${read} · asking again…` : read
}
