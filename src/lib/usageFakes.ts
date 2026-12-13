import type {
  AccountUsage_Serialize as AccountUsage,
  Limit_Serialize as Limit,
  MachineUsage_Serialize as MachineUsage,
  Usage_Serialize as Usage,
} from './bindings'
import type { Severity } from './usage'
import { UsageState, type UsageCalls } from './usage.svelte'

export const NOW = Date.parse('2026-12-13T12:00:00.000Z')

export const READ_AT = '2026-12-13T12:00:00.000Z'

export const limit = (
  label: string,
  percent: number,
  resets_at: string | null = null,
  severity: Severity = 'normal',
): Limit => ({
  label,
  percent,
  severity,
  resets_at,
})

export const account = (more: Partial<AccountUsage> = {}): AccountUsage => ({
  agent: 'claude',
  title: 'Claude Code',
  account: '',
  label: '',
  active: false,
  plan: null,
  limits: [],
  loading: false,
  read_at: READ_AT,
  extra: null,
  notice: null,
  error: null,
  also_on: [],
  ...more,
})

export const WORK = account({
  label: 'work',
  active: true,
  plan: 'max',
  limits: [
    limit('session (5h)', 34, '2026-12-13T14:14:00.000Z'),
    limit('week', 81, '2026-12-16T16:00:00.000Z', 'warning'),
    limit('week · Opus', 12, '2026-12-16T16:00:00.000Z'),
  ],
})

export const PERSONAL = account({
  account: 'personal',
  label: 'personal',
  plan: 'pro',
  limits: [limit('session (5h)', 8, '2026-12-13T16:23:00.000Z'), limit('week', 19, '2026-12-16T16:00:00.000Z')],
})

export const CODEX = account({
  agent: 'codex',
  title: 'Codex',
  plan: 'plus',
  limits: [limit('session (5h)', 22, '2026-12-13T15:41:00.000Z'), limit('week', 9, '2026-12-17T22:00:00.000Z')],
})

export const MOCKUP = [WORK, PERSONAL, CODEX]

export const machine = (name: string, more: Partial<MachineUsage> = {}): MachineUsage => ({
  name,
  state: 'linked',
  seen: READ_AT,
  read_at: READ_AT,
  error: null,
  accounts: [],
  ...more,
})

export const usage = (accounts: AccountUsage[] = MOCKUP, machines: MachineUsage[] = []): Usage => ({
  accounts,
  machines,
})

export const answer = <T>(data: T) => Promise.resolve({ status: 'ok' as const, data })

export const refusal = (message: string) =>
  Promise.resolve({ status: 'error' as const, error: { code: 'failed' as const, message } })

export const never = () => new Promise<never>(() => {})

export const stateOf = async (calls: UsageCalls['usage'], every = false) => {
  const state = new UsageState(1, { usage: calls }, () => NOW)
  await state.load(every ? 'every' : 'machine')
  return state
}

export const readOf = (accounts: AccountUsage[] = MOCKUP) => stateOf(() => answer(usage(accounts)))
