import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { FlowStart } from '../../lib/flowStart.svelte'
import { StartForm } from '../../lib/startForm.svelte'
import { StartLater } from '../../lib/startLater.svelte'
import AgentForm from './AgentForm.svelte'
import agentSource from './AgentForm.svelte?raw'
import IssueForm from './IssueForm.svelte'
import issueSource from './IssueForm.svelte?raw'
import startSource from './Start.svelte?raw'
import Switch from './Switch.svelte'
import switchSource from './Switch.svelte?raw'

const ok = <T>(data: T) => Promise.resolve({ status: 'ok' as const, data })

const pending = () => new Promise<never>(() => {})

const SHOP = { id: 3, name: 'shop', workspaces: [{ id: 30, name: 'main' }] }

const TEAM = { name: 'Full issue', description: '', default: true, problems: [], roles: [{ role: 'coder', agent: 'claude' }] }

const ISSUE = {
  source: 'github',
  key: '#5',
  title: 'Totals are off',
  url: 'https://github.com/acme/shop/issues/5',
  state: 'open',
  closed: false,
  labels: [],
  author: 'ada',
  updated_at: '2026-11-08T17:02:11Z',
  branch: 'issue-5-totals',
  project: null,
}

const FAKES = {
  startProjects: () => ok({ boot: 'b', projects: [SHOP] }),
  installedAgents: () => ok({ agents: [{ agent: 'claude', command: 'claude', installed: true }], accounts: [] }),
  agentModels: (agent: string) => ok({ agent, models: [] }),
  startAgent: pending,
  startIssue: pending,
  issueFlows: () => ok({ flows: [TEAM] }),
  startFlow: pending,
  queueAdd: pending,
}

const ready = async (on: boolean, issue = false) => {
  const form = new StartForm(FAKES, () => {}, { agent: null, workspace: null })
  await form.load()
  if (issue) {
    form.forIssue({ project: 3, places: [{ project: 3, workspace: null, label: 'shop', worktree: true }], issue: ISSUE, prompt: 'Fix #5' })
  }
  const later = Object.assign(new StartLater(form, FAKES, () => {}), { on })
  return { form, later, flows: new FlowStart(form, FAKES, { flow: null }) }
}

type Ready = Awaited<ReturnType<typeof ready>>

const agentDrawn = ({ form, later }: Ready) => render(AgentForm, { props: { form, later, sendable: true } }).body

const issueDrawn = ({ form, later, flows }: Ready) =>
  render(IssueForm, { props: { form, later, sendable: true, flows } }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

const labels = (body: string) => [...body.matchAll(/<label class="label[^"]*" for="[^"]+">([^<]+)<\/label>/g)].map(([, text]) => text)

const notes = (body: string) => [...flat(body).matchAll(/<p class="note[^"]*">([^<]*)<\/p>/g)].map(([, text]) => text)

const button = (body: string) =>
  body.match(/<button class="button primary[^"]*" type="submit"[^>]*>([^]*?)<\/button>/)?.[1].replace(/<[^>]*>|\s/g, '')

const MODEL_NOTE = 'A scheduled agent runs with its default model.'

describe('Starting later, the agent form', () => {
  it('stays as it is on Now, with When under the prompt', async () => {
    const body = agentDrawn(await ready(false))
    expect(labels(body)).toEqual(['Workspace', 'Agent', 'Model', 'Prompt'])
    expect(notes(body)).toEqual(['The agent starts in a new tab in this workspace.'])
    expect(button(body)).toBe('Start')
    expect(body.indexOf('>Prompt</label>')).toBeLessThan(body.indexOf('>When</p>'))
  })

  it('says Schedule on Later and gives the model a note', async () => {
    const body = agentDrawn(await ready(true))
    expect(labels(body)).toEqual(['Workspace', 'Agent', 'Prompt'])
    expect(notes(body)).toContain(MODEL_NOTE)
    expect(button(body)).toBe('Schedule')
  })

  it('says where each run starts in place of Own worktree with Repeat', async () => {
    const opened = await ready(true)
    opened.later.repeat = true
    opened.form.ownWorktree = true
    const body = agentDrawn(opened)
    expect(body).not.toContain('>Own worktree<')
    expect(labels(body)).not.toContain('Branch')
    expect(notes(body)[0]).toBe(
      "Each run starts in a new worktree of this workspace's project, from its default branch.",
    )
  })

  it('says Scheduling… while it sends', async () => {
    const opened = await ready(true)
    opened.form.sending = true
    expect(button(agentDrawn(opened))).toBe('Scheduling…')
  })
})

describe('Starting later, the issue form', () => {
  it('stays as it is on Now', async () => {
    const body = issueDrawn(await ready(false, true))
    expect(labels(body)).toEqual(['Where', 'Branch', 'Agent', 'Model', 'Your words'])
    expect(button(body)).toBe('Start')
  })

  it('leaves out the model and its own words on Later, each with a note', async () => {
    const body = issueDrawn(await ready(true, true))
    expect(labels(body)).toEqual(['Where', 'Branch', 'Agent'])
    expect(notes(body)).toEqual(expect.arrayContaining([MODEL_NOTE, 'A scheduled issue starts with its own prompt only.']))
    expect(button(body)).toBe('Schedule')
    expect(body).not.toContain('>Repeat<')
  })

  it('offers a flow only the free machine', async () => {
    const opened = await ready(true, true)
    await opened.flows.use('flow')
    const body = issueDrawn(opened)
    expect(body).toMatch(/aria-pressed="true"[^>]*>When a machine is free<\/button>/)
    expect(body).not.toContain('A scheduled issue starts with its own prompt only.')
  })

  it('says Scheduling… while it sends', async () => {
    const opened = await ready(true, true)
    opened.form.sending = true
    expect(button(issueDrawn(opened))).toBe('Scheduling…')
  })
})

describe('Starting later, the wiring', () => {
  it('schedules from each form on Later', () => {
    expect(flat(agentSource)).toContain('const send = () => void (later.on ? later.schedule() : form.start())')
    expect(flat(issueSource)).toContain(
      'const send = () => void (later.on ? later.scheduleIssue(flows) : inFlow ? flows.start() : form.startIssue())',
    )
    expect(flat(agentSource)).toContain('<When {later} kind="agent" {usage} disabled={form.sending} />')
    expect(flat(issueSource)).toContain("<When {later} kind={inFlow ? 'flow' : 'issue'} {usage} disabled={form.sending} />")
  })

  it('hands the scheduling to the screen', () => {
    expect(flat(startSource)).toContain('later = new StartLater(form, commands, () => onscheduled()),')
  })

  it('keeps a note in place of a field 22 px over the next one', () => {
    expect(flat(agentSource)).toContain('.instead { padding-bottom: 22px; }')
    expect(flat(issueSource)).toContain('.instead { padding-bottom: 22px; }')
  })
})

describe('Switch, with a note', () => {
  it('draws the note under its label', () => {
    const body = render(Switch, { props: { label: 'Repeat', note: 'Each run gets its own worktree' } }).body
    expect(body).toMatch(
      /<span class="text[^"]*"><span class="words[^"]*">Repeat<\/span> <span class="note[^"]*">Each run gets its own worktree<\/span><\/span>/,
    )
  })

  it('sets the note small and muted', () => {
    expect(flat(switchSource)).toContain('.note { color: var(--muted); font-size: 13px; }')
  })
})
