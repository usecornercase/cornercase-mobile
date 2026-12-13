import { describe, expect, it, vi } from 'vitest'
import type { AgentAccounts_Serialize as AgentAccounts, CommandError, QueueAdd } from './bindings'
import { FlowStart } from './flowStart.svelte'
import { AGENT_EMPTY, BRANCH_EMPTY, PLACE_EMPTY, PROMPT_EMPTY, StartForm, WORKSPACE_EMPTY } from './startForm.svelte'
import { CLOCK_EMPTY, DATE_EMPTY, TIME_PAST } from './startLater'
import { SCHEDULE_UNANSWERED, StartLater, type LaterCalls } from './startLater.svelte'

type Added = Awaited<ReturnType<LaterCalls['queueAdd']>>

const NOW = new Date(2026, 11, 13, 14, 40).getTime()

const answer = <T>(data: T) => Promise.resolve({ status: 'ok' as const, data })

const refusal = (error: CommandError): Promise<Added> => Promise.resolve({ status: 'error', error })

const ACCOUNTS: AgentAccounts[] = [
  {
    agent: 'claude',
    default: '',
    options: [
      { name: '', label: 'Own login', login: 'signed-in' },
      { name: 'work', label: 'Work', login: 'signed-in' },
    ],
  },
]

const TICKET = {
  source: 'github',
  key: '#12',
  title: 'Login breaks',
  url: 'https://github.com/acme/shop/issues/12',
  state: 'open',
  closed: false,
  labels: [],
  author: 'ada',
  updated_at: '2026-11-08T17:02:11Z',
  branch: 'issue-12-login',
  project: null,
}

const FLOW = {
  name: 'Full issue',
  description: 'all of it',
  default: true,
  problems: [],
  roles: [{ role: 'orchestrator', agent: 'claude' }],
}

const SHOP = { id: 1, name: 'shop', workspaces: [{ id: 12, name: 'main' }] }

const startCalls = () => ({
  startProjects: () => answer({ boot: 'boot-1', projects: [SHOP] }),
  installedAgents: () => answer({ agents: [{ agent: 'claude', command: 'claude', installed: true }], accounts: ACCOUNTS }),
  agentModels: (agent: string) => answer({ agent, models: [] }),
  startAgent: vi.fn(),
  startIssue: vi.fn(),
  issueFlows: () => answer({ flows: [FLOW] }),
  startFlow: vi.fn(),
})

const made = async (queueAdd: LaterCalls['queueAdd'] = () => answer(null)) => {
  const calls = { ...startCalls(), queueAdd: vi.fn(queueAdd) }
  const form = new StartForm(calls, vi.fn(), { agent: null, workspace: null })
  const onscheduled = vi.fn()
  const later = new StartLater(form, calls, onscheduled, () => NOW)
  later.on = true
  await form.load()
  return { form, later, calls, onscheduled, flows: new FlowStart(form, calls, { flow: null }) }
}

const filled = async (queueAdd?: LaterCalls['queueAdd']) => {
  const built = await made(queueAdd)
  built.form.workspace = 12
  built.form.model = 'opus'
  built.form.prompt = ' fix the login '
  return built
}

const forIssue = async (queueAdd?: LaterCalls['queueAdd']) => {
  const built = await made(queueAdd)
  const places = [{ project: 1, workspace: null, label: 'shop', worktree: true }]
  built.form.forIssue({ project: 1, places, issue: TICKET, prompt: 'Work on #12' })
  built.form.prompt = 'my own words'
  return built
}

const sent = (calls: { queueAdd: ReturnType<typeof vi.fn> }): QueueAdd => calls.queueAdd.mock.calls[0][0]

const agentAdd = (more: Partial<QueueAdd> = {}): QueueAdd => ({
  when: { kind: 'at', at: 'in 2h' },
  place: { kind: 'workspace', workspace: 12 },
  agent: 'claude',
  flow: '',
  prompt: ' fix the login ',
  key: '',
  source: '',
  issue_branch: '',
  accounts: [],
  boot: 'boot-1',
  ...more,
})

describe('StartLater, scheduling an agent', () => {
  it('sends the open workspace, the time and the boot, without the model', async () => {
    const { later, calls, onscheduled } = await filled()
    await later.schedule()
    expect(sent(calls)).toEqual(agentAdd())
    expect(onscheduled).toHaveBeenCalledOnce()
  })

  it('sends its own worktree with the branch', async () => {
    const { form, later, calls } = await filled()
    form.ownWorktree = true
    form.branch = 'feat/x'
    later.choose('reset')
    await later.schedule()
    const place = { kind: 'worktree' as const, project: 1, branch: 'feat/x' }
    expect(sent(calls)).toEqual(agentAdd({ when: { kind: 'at', at: 'claude reset' }, place }))
  })

  it('sends a repeat to the project, whatever the worktree switch says', async () => {
    const { form, later, calls } = await filled()
    form.ownWorktree = true
    later.repeat = true
    later.choose('tonight')
    await later.schedule()
    const place = { kind: 'worktree' as const, project: 1, branch: '' }
    expect(sent(calls)).toEqual(agentAdd({ when: { kind: 'every', every: 'day 22:00' }, place }))
    expect(form.branchError).toBeNull()
  })

  it('sends the account only when it is not the default', async () => {
    const { form, later, calls } = await filled()
    form.accounts.choose('claude', 'work')
    later.choose('free')
    await later.schedule()
    const accounts = [{ agent: 'claude', account: 'work' }]
    expect(sent(calls)).toEqual(agentAdd({ when: { kind: 'free' }, accounts }))
  })

  it('sends a picked time as the minutes to it', async () => {
    const { later, calls } = await filled()
    later.choose('pick')
    later.at = '2026-12-13T16:00'
    await later.schedule()
    expect(sent(calls).when).toEqual({ kind: 'at', at: 'in 80m' })
  })

  it('sends nothing and shows every error when the form is empty', async () => {
    const { form, later, calls, onscheduled } = await made()
    form.workspace = null
    form.agent = ''
    form.ownWorktree = true
    later.choose('pick')
    await later.schedule()
    const errors = [form.workspaceError, form.agentError, form.promptError, form.branchError, later.error]
    expect(errors).toEqual([WORKSPACE_EMPTY, AGENT_EMPTY, PROMPT_EMPTY, BRANCH_EMPTY, DATE_EMPTY])
    expect(calls.queueAdd).not.toHaveBeenCalled()
    expect(onscheduled).not.toHaveBeenCalled()
  })

  it('refuses a repeat at a picked time without one', async () => {
    const { later, calls } = await filled()
    later.repeat = true
    later.choose('pick')
    await later.schedule()
    expect(later.error).toBe(CLOCK_EMPTY)
    expect(calls.queueAdd).not.toHaveBeenCalled()
  })

  it('clears the time s error with another chip', async () => {
    const { later } = await filled()
    later.choose('pick')
    await later.schedule()
    later.choose('in-2h')
    expect(later.error).toBeNull()
  })

  it('keeps what was typed and shows cornercase s reason on a refusal', async () => {
    const { form, later, onscheduled } = await filled(() => refusal({ code: 'failed', message: 'no such workspace' }))
    await later.schedule()
    expect([form.formError, form.sending, form.prompt, form.workspace]).toEqual([
      'no such workspace',
      false,
      ' fix the login ',
      12,
    ])
    expect(onscheduled).not.toHaveBeenCalled()
  })

  it('says it may have been scheduled when cornercase did not answer', async () => {
    const { form, later } = await filled(() => refusal({ code: 'unanswered', message: 'lost' }))
    await later.schedule()
    expect(form.formError).toBe(SCHEDULE_UNANSWERED)
  })

  it('sends once while it is sending, and stays sending after it is scheduled', async () => {
    let open: (added: Added) => void = () => {}
    const { form, later, calls } = await filled(() => new Promise((resolve) => (open = resolve)))
    const first = later.schedule()
    await later.schedule()
    open({ status: 'ok', data: null })
    await first
    expect(calls.queueAdd).toHaveBeenCalledOnce()
    expect(form.sending).toBe(true)
  })

  it('leaves the memory of the last agent and workspace alone', async () => {
    const memory = { agent: null, workspace: null }
    const calls = { ...startCalls(), queueAdd: vi.fn(() => answer(null)) }
    const form = new StartForm(calls, vi.fn(), memory)
    await form.load()
    Object.assign(form, { workspace: 12, prompt: 'go' })
    await new StartLater(form, calls, vi.fn(), () => NOW).schedule()
    expect(memory).toEqual({ agent: null, workspace: null })
  })
})

describe('StartLater, scheduling an issue', () => {
  it('sends the agent, the place and the issue, without words of its own', async () => {
    const { form, later, flows, calls, onscheduled } = await forIssue()
    form.branch = 'fix/other'
    await later.scheduleIssue(flows)
    expect(sent(calls)).toEqual({
      when: { kind: 'at', at: 'in 2h' },
      place: { kind: 'worktree', project: 1, branch: 'fix/other' },
      agent: 'claude',
      flow: '',
      prompt: '',
      key: '#12',
      source: 'github',
      issue_branch: 'issue-12-login',
      accounts: [],
      boot: 'boot-1',
    })
    expect(onscheduled).toHaveBeenCalledOnce()
  })

  it('sends a flow for a free machine, with the team s accounts and no agent', async () => {
    const { form, later, flows, calls } = await forIssue()
    await flows.use('flow')
    form.accounts.choose('claude', 'work')
    await later.scheduleIssue(flows)
    expect(sent(calls)).toEqual({
      when: { kind: 'free' },
      place: { kind: 'worktree', project: 1, branch: 'issue-12-login' },
      agent: '',
      flow: 'Full issue',
      prompt: '',
      key: '#12',
      source: 'github',
      issue_branch: 'issue-12-login',
      accounts: [{ agent: 'claude', account: 'work' }],
      boot: 'boot-1',
    })
  })

  it('ignores Repeat for an issue', async () => {
    const { later, flows, calls } = await forIssue()
    later.repeat = true
    later.choose('reset')
    await later.scheduleIssue(flows)
    expect(sent(calls).when).toEqual({ kind: 'at', at: 'claude reset' })
  })

  it('sends nothing without a place', async () => {
    const { form, later, flows, calls } = await forIssue()
    form.place = null
    await later.scheduleIssue(flows)
    expect(form.placeError).toBe(PLACE_EMPTY)
    expect(calls.queueAdd).not.toHaveBeenCalled()
  })

  it('sends nothing while it is sending', async () => {
    const { form, later, flows, calls } = await forIssue()
    form.sending = true
    await later.scheduleIssue(flows)
    expect(calls.queueAdd).not.toHaveBeenCalled()
  })
})

describe('StartLater, what it shows', () => {
  it('falls back to the free machine in a flow', async () => {
    const { later } = await made()
    later.choose('tonight')
    expect(later.chosen('flow', NOW)).toBe('free')
    expect(later.hint('flow', [], NOW)).toContain('A flow cannot be scheduled for a time.')
  })

  it('repeats only for an agent', async () => {
    const { later } = await made()
    later.repeat = true
    expect([later.repeats('agent'), later.repeats('issue'), later.repeats('flow')]).toEqual([true, false, false])
    expect(later.chips('agent', NOW)[0].label).toBe('Every 2 h')
    expect(later.chips('issue', NOW)[0].label).toBe('In 2 h')
  })

  it('gives no hint that repeats the time s error, until the time is fixed', async () => {
    const { later } = await filled()
    later.choose('pick')
    later.at = '2026-12-13T09:00'
    await later.schedule()
    expect([later.error, later.hint('agent', [], NOW)]).toEqual([TIME_PAST, ''])
    later.at = '2026-12-13T16:00'
    expect(later.hint('agent', [], NOW)).toBe('Starts in 1 h 20 min.')
  })

  it('gives no hint that repeats a missing time of day', async () => {
    const { later } = await filled()
    later.repeat = true
    later.choose('pick')
    await later.schedule()
    expect([later.error, later.hint('agent', [], NOW)]).toEqual([CLOCK_EMPTY, ''])
    later.clock = '09:00'
    expect(later.hint('agent', [], NOW)).toBe("Every day at 09:00, on the machine's clock.")
  })

  it('forgets a refused time once Repeat changes what the field asks for', async () => {
    const { later } = await filled()
    later.choose('pick')
    later.at = '2026-12-13T09:00'
    await later.schedule()
    later.repeat = true
    expect([later.error, later.hint('agent', [], NOW)]).toEqual([null, 'Choose a time.'])
    await later.schedule()
    later.repeat = false
    expect([later.error, later.hint('agent', [], NOW)]).toEqual([null, 'That time has passed.'])
  })

  it('hints again when the time changes into another mistake', async () => {
    const { later } = await filled()
    later.choose('pick')
    later.at = '2026-12-13T09:00'
    await later.schedule()
    later.at = ''
    expect([later.error, later.hint('agent', [], NOW)]).toEqual([TIME_PAST, 'Choose a date and a time.'])
  })

  it('hints at the chosen moment', async () => {
    const { later } = await made()
    expect(later.hint('agent', [], NOW)).toBe('Starts at 16:40.')
  })
})
