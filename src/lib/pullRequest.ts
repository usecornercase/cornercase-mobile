import type {
  PullCheck_Serialize as PullCheck,
  PullOutcome_Serialize as PullOutcome,
  PullProvider_Serialize as PullProvider,
  PullRead_Serialize as PullRead,
  PullRequest_Serialize as PullRequest,
  PullState_Serialize as PullState,
} from './bindings'
import { span } from './board'

export type Tone = 'done' | 'working' | 'failed' | 'waiting' | 'merged' | 'quiet'

export type Words = { noun: string; checks: string; tool: string; site: string }

export type Tagged = { text: string; tone: Tone }

export type Standing = 'merged' | 'closed' | 'conflicts' | 'failing' | 'pending' | 'passing' | 'none'

export type Mark = { text: string; tone: Tone; struck: boolean; spoken: string }

export type Chip = { reference: string; state: Tone; detail: Tagged | null; spoken: string }

export type Tally = { passed: number; counted: number; skipped: number }

export type WorkspaceEntry = { label: string; dot: string | null; tab: 'changes' | 'pr' }

type Outcome = { shown: string | null; said: string | null; tone: Tone; face: string }

const GITHUB: Words = { noun: 'pull request', checks: 'checks', tool: 'gh', site: 'GitHub' }

const GITLAB: Words = { noun: 'merge request', checks: 'pipeline', tool: 'glab', site: 'GitLab' }

const STATES: Record<PullState, Tagged> = {
  open: { text: 'Open', tone: 'done' },
  draft: { text: 'Draft', tone: 'quiet' },
  merged: { text: 'Merged', tone: 'merged' },
  closed: { text: 'Closed', tone: 'failed' },
  other: { text: '?', tone: 'quiet' },
}

const TONES: Record<Standing, Tone> = {
  merged: 'merged',
  closed: 'quiet',
  conflicts: 'waiting',
  failing: 'failed',
  pending: 'working',
  passing: 'done',
  none: 'quiet',
}

const GLYPHS: Partial<Record<Standing, string>> = { conflicts: '!', failing: '✗', pending: '•', passing: '✓' }

const OUTCOMES: Record<PullOutcome, Outcome> = {
  failed: { shown: 'failed', said: 'failed', tone: 'failed', face: 'failed' },
  pending: { shown: 'running', said: 'running', tone: 'quiet', face: 'working' },
  passed: { shown: null, said: 'passed', tone: 'quiet', face: 'done' },
  skipped: { shown: 'skipped', said: 'skipped', tone: 'quiet', face: 'idle' },
  other: { shown: null, said: null, tone: 'quiet', face: 'idle' },
}

const SECOND = 1000

const JUST_NOW = 5 * SECOND

const MINUTE = 60 * SECOND

const COLOURS: Record<Tone, string> = {
  done: 'var(--done)',
  working: 'var(--working)',
  failed: 'var(--failed)',
  waiting: 'var(--waiting)',
  merged: 'var(--merged-text)',
  quiet: 'var(--muted)',
}

export const colourOf = (tone: Tone) => COLOURS[tone]

export const words = (provider: PullProvider) => (provider === 'gitlab' ? GITLAB : GITHUB)

export const reference = (pull: PullRequest) => `${pull.provider === 'gitlab' ? '!' : '#'}${pull.number}`

export const stateTag = (state: PullState) => STATES[state]

const rollup = (pull: PullRequest): Standing => {
  switch (pull.checks) {
    case 'failing':
    case 'pending':
    case 'passing':
      return pull.checks
    default:
      return 'none'
  }
}

const standingOf = (pull: PullRequest): Standing => {
  if (pull.state === 'merged' || pull.state === 'closed') return pull.state
  return pull.conflicts ? 'conflicts' : rollup(pull)
}

export const standing = (pull: PullRequest): { kind: Standing; tone: Tone } => {
  const kind = standingOf(pull)
  return { kind, tone: TONES[kind] }
}

const said = (kind: Standing, checks: string) => {
  switch (kind) {
    case 'failing':
      return `${checks} failing`
    case 'pending':
      return `${checks} running`
    case 'passing':
      return `${checks} passing`
    case 'none':
      return null
    default:
      return kind
  }
}

const named = (noun: string, pull: PullRequest, detail: string | null) =>
  detail === null ? `${noun} ${pull.number}` : `${noun} ${pull.number}, ${detail}`

export const mark = (pull: PullRequest): Mark => {
  const { kind, tone } = standing(pull)
  const glyph = GLYPHS[kind]
  const { noun, checks } = words(pull.provider)
  return {
    text: glyph === undefined ? reference(pull) : `${reference(pull)} ${glyph}`,
    tone,
    struck: kind === 'closed',
    spoken: named(noun, pull, said(kind, checks)),
  }
}

export const workspaceEntry = (pull: PullRequest | null): WorkspaceEntry => {
  if (pull === null) return { label: 'Workspace', dot: null, tab: 'changes' }
  return { label: `Workspace, ${mark(pull).spoken}`, dot: colourOf(standing(pull).tone), tab: 'pr' }
}

const detailOf = (pull: PullRequest, kind: Standing, checks: string) => {
  switch (kind) {
    case 'failing':
      return pull.failed.length > 0 ? `${pull.failed.length} failed` : `${checks} failing`
    case 'pending':
      return `${checks} running`
    case 'passing':
      return `${checks} passed`
    case 'none':
      return null
    default:
      return kind
  }
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const chip = (pull: PullRequest): Chip => {
  const { kind, tone } = standing(pull)
  const { noun, checks } = words(pull.provider)
  const text = detailOf(pull, kind, checks)
  return {
    reference: reference(pull),
    state: stateTag(pull.state).tone,
    detail: text === null ? null : { text, tone },
    spoken: named(capital(noun), pull, text),
  }
}

export const tally = (checks: readonly PullCheck[]): Tally => {
  const skipped = checks.filter((check) => check.outcome === 'skipped').length
  const passed = checks.filter((check) => check.outcome === 'passed').length
  return { passed, counted: checks.length - skipped, skipped }
}

export const checksLine = (pull: PullRequest) => {
  const title = capital(words(pull.provider).checks)
  const checks = pull.all_checks ?? []
  if (checks.length === 0) return `No ${words(pull.provider).checks}`
  const { passed, counted, skipped } = tally(checks)
  const line = `${title} · ${passed} of ${counted} passed`
  return skipped > 0 ? `${line} · ${skipped} skipped` : line
}

export const outcomeWord = (outcome: PullOutcome) => OUTCOMES[outcome].shown

export const outcomeTone = (outcome: PullOutcome) => OUTCOMES[outcome].tone

export const faceOf = (outcome: PullOutcome) => OUTCOMES[outcome].face

export const checkName = (check: PullCheck) =>
  [check.name, check.workflow, OUTCOMES[check.outcome].said].filter((part) => part !== null && part !== '').join(', ')

export const branches = (read: PullRead) => {
  if (read.branch === null) return null
  const base = read.pull_request?.base ?? null
  return base === null ? read.branch : `${read.branch} → ${base}`
}

export const conflictLine = (pull: PullRequest) => {
  if (!pull.conflicts) return null
  return pull.base === null ? 'Conflicts' : `Conflicts with ${pull.base}`
}

export const ago = (askedAt: number, now: number) => {
  const past = now - askedAt
  if (past < JUST_NOW) return 'just now'
  if (past < MINUTE) return `${Math.floor(past / SECOND)} s ago`
  return `${span(past)} ago`
}

export const footnote = (read: PullRead, askedAt: number, now: number) => {
  const asked = read.pull_request === null ? 'Asked' : `Asked to ${words(read.pull_request.provider).tool}`
  return `${asked} on the machine ${ago(askedAt, now)}`
}
