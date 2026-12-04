import { describe, expect, it, vi } from 'vitest'
import type { AgentModels, CommandError } from './bindings'
import { StartForm, type Reply, type StartCalls } from './startForm.svelte'
import { ANOTHER_MODEL, StartModels, modelChoice } from './startModels.svelte'

const ok = <T>(data: T) => Promise.resolve({ status: 'ok' as const, data })

const OFFLINE: CommandError = { code: 'not_connected', message: 'offline' }

const CLAUDE = ['opus', 'sonnet', 'haiku']

const suggested = (agent: string): AgentModels => ({ agent, models: agent === 'claude' ? CLAUDE : [] })

const listing = (agent: string): Promise<Reply<AgentModels>> => Promise.resolve({ ok: true, data: suggested(agent) })

const gate = <T>() => {
  let open: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => (open = resolve))
  return { promise, open }
}

describe('StartModels', () => {
  it('reads the models of an agent once, whether they are still coming or already read', async () => {
    const reply = gate<Reply<AgentModels>>()
    const read = vi.fn(() => reply.promise)
    const models = new StartModels(read)
    const first = models.read('claude')
    void models.read('claude')
    expect(models.of('claude')).toEqual([])
    reply.open({ ok: true, data: suggested('claude') })
    await first
    await models.read('claude')
    expect(read).toHaveBeenCalledTimes(1)
    expect(models.of('claude')).toEqual(CLAUDE)
  })

  it('reads nothing without an agent', async () => {
    const read = vi.fn(listing)
    await new StartModels(read).read('')
    expect(read).not.toHaveBeenCalled()
  })

  it('offers none after a failure, and reads them again the next time', async () => {
    const replies: Reply<AgentModels>[] = [{ ok: false, error: 'offline' }, { ok: true, data: suggested('claude') }]
    const read = vi.fn(() => Promise.resolve(replies.shift() ?? { ok: false as const, error: 'gone' }))
    const models = new StartModels(read)
    await models.read('claude')
    expect(models.of('claude')).toEqual([])
    await models.read('claude')
    expect(models.of('claude')).toEqual(CLAUDE)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('forgets what it read, and reads it again', async () => {
    const read = vi.fn(listing)
    const models = new StartModels(read)
    await models.read('claude')
    models.forget()
    expect(models.of('claude')).toEqual([])
    await models.read('claude')
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('drops an answer that comes after it forgot', async () => {
    const reply = gate<Reply<AgentModels>>()
    const models = new StartModels(() => reply.promise)
    const late = models.read('claude')
    models.forget()
    reply.open({ ok: true, data: suggested('claude') })
    await late
    expect(models.of('claude')).toEqual([])
  })
})

describe('modelChoice', () => {
  it.each<[string, string, boolean, string]>([
    ['the default for no model', '', false, ''],
    ['a suggested model', 'sonnet', false, 'sonnet'],
    ['a padded suggested model', ' opus ', false, 'opus'],
    ['another model for one not suggested', 'gpt-5', false, ANOTHER_MODEL],
    ['another model once chosen, even before a name', '', true, ANOTHER_MODEL],
    ['another model once chosen, even for a suggested name', 'opus', true, ANOTHER_MODEL],
  ])('gives %s', (_, model, another, expected) => {
    expect(modelChoice(CLAUDE, model, another)).toBe(expected)
  })

  it('never takes a model cornercase could suggest for another model', () => {
    expect(ANOTHER_MODEL.trim()).not.toBe(ANOTHER_MODEL)
  })
})

const formWith = (
  models: StartCalls['agentModels'] = (agent) => ok(suggested(agent)),
  boots: string[] = ['boot-1'],
) => {
  const agentModels = vi.fn(models)
  const calls = {
    startProjects: () =>
      ok({ boot: boots.shift() ?? 'boot-1', projects: [{ id: 1, name: 'web', workspaces: [{ id: 11, name: 'main' }] }] }),
    installedAgents: () =>
      ok({ agents: ['claude', 'codex'].map((agent) => ({ agent, command: agent, installed: true })), accounts: [] }),
    agentModels,
    startAgent: vi.fn(() => ok({ project: 1, workspace: 11, tab: 3, pane: 4, warning: null })),
    startIssue: vi.fn(),
    issueFlows: vi.fn(),
    startFlow: vi.fn(),
  }
  return { form: new StartForm(calls, vi.fn(), { agent: null, workspace: null }), calls }
}

describe('StartForm models', () => {
  it('reads the models of the agent it chose once the agents came', async () => {
    const { form, calls } = formWith()
    await form.load()
    expect(calls.agentModels.mock.calls).toEqual([['claude']])
    expect(form.models.of('claude')).toEqual(CLAUDE)
  })

  it('reads the models of each agent chosen, and leaves another model', async () => {
    const { form, calls } = formWith()
    await form.load()
    form.chooseModel(ANOTHER_MODEL)
    form.chooseAgent('codex')
    expect(calls.agentModels.mock.calls).toEqual([['claude'], ['codex']])
    expect([form.agent, form.anotherModel]).toEqual(['codex', false])
  })

  it('forgets the models after the server restarted and reads them again for the agent chosen', async () => {
    const { form, calls } = formWith(undefined, ['boot-1', 'boot-2'])
    await form.load()
    await form.see(false)
    await form.see(true)
    expect(calls.agentModels.mock.calls).toEqual([['claude'], ['claude']])
    expect(form.models.of('claude')).toEqual(CLAUDE)
  })

  it('offers no models while the read failed', async () => {
    const { form } = formWith(() => Promise.resolve({ status: 'error' as const, error: OFFLINE }))
    await form.load()
    expect([form.models.of('claude'), form.modelChoice]).toEqual([[], ''])
  })

  it('sends the model chosen', async () => {
    const { form, calls } = formWith()
    await form.load()
    form.chooseModel('sonnet')
    form.prompt = 'fix the login'
    await form.start()
    expect(calls.startAgent).toHaveBeenCalledWith(expect.objectContaining({ agent: 'claude', model: 'sonnet' }))
  })

  it('empties a suggested model for another model, and keeps one typed', async () => {
    const { form } = formWith()
    await form.load()
    form.chooseModel('opus')
    form.chooseModel(ANOTHER_MODEL)
    expect([form.model, form.modelChoice]).toEqual(['', ANOTHER_MODEL])
    form.model = 'gpt-x'
    form.chooseModel(ANOTHER_MODEL)
    expect(form.model).toBe('gpt-x')
    form.chooseModel('')
    expect([form.model, form.modelChoice, form.anotherModel]).toEqual(['', '', false])
  })
})
