import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CommandError,
  IssueInfo_Serialize as IssueInfo,
  ListedInfo_Serialize as ListedInfo,
  ListFilter_Deserialize as ListFilter,
  Lists_Serialize as Lists,
  PlaceInfo_Serialize as PlaceInfo,
  ProjectChoice,
  ReadIssue_Serialize as ReadIssue,
  SourceInfo_Serialize as SourceInfo,
  Sources_Serialize as Sources,
  StartChoices_Serialize as StartChoices,
} from './bindings'
import {
  ANY_FILTERS,
  IssueState,
  IssuesState,
  SEARCH_DELAY,
  type Filters,
  type IssueCalls,
  type ReadCalls,
} from './issues.svelte'
import type { Found } from './issueSweep'
import { CHOICES_UNANSWERED } from './startForm.svelte'

const MACHINE = 1
const PROJECT = 7
const NOTES = 8
const BOOT = 'b1'

type Answer<T> = { status: 'ok'; data: T } | { status: 'error'; error: CommandError }

const answered = <T>(data: T): Promise<Answer<T>> => Promise.resolve({ status: 'ok', data })

const refusal = <T>(message: string, code: CommandError['code'] = 'failed'): Promise<Answer<T>> =>
  Promise.resolve({ status: 'error', error: { code, message } })

const tracker = (source: string, more: Partial<SourceInfo> = {}): SourceInfo => ({
  source,
  name: source.toUpperCase(),
  repository: source === 'github' || source === 'gitlab',
  state: 'connected',
  missing: [],
  reason: null,
  ...more,
})

const issue = (key: string, title: string, labels: string[] = []): IssueInfo => ({
  source: 'github',
  key,
  title,
  url: `https://github.com/acme/shop/issues/${key.slice(1)}`,
  state: 'open',
  closed: false,
  labels,
  author: 'grace',
  updated_at: '2026-11-09T09:20:24Z',
  branch: `issue-${key.slice(1)}`,
  project: PROJECT,
})

const listed = (source: string, count: number, more: Partial<ListedInfo> = {}): ListedInfo => ({
  source,
  count,
  cached: false,
  error: null,
  project: null,
  next: null,
  search: null,
  ...more,
})

const ACME_41 = issue('#41', 'Checkout forgets the coupon', ['bug', 'checkout'])
const ACME_38 = issue('#38', 'Add a dark theme', ['design'])
const ENG_42 = { ...issue('ENG-42', 'Speed up the search'), source: 'shortcut', project: null }

const found = (listedIssue: IssueInfo): Found => ({
  ...listedIssue,
  project: listedIssue.project ?? PROJECT,
  repository: listedIssue.project !== null,
})

const lists = (issues: IssueInfo[], sources: ListedInfo[] = [listed('github', issues.length)]): Lists => ({
  project: PROJECT,
  issues,
  sources,
})

const sources = (...trackers: SourceInfo[]): Sources => ({ project: PROJECT, sources: trackers, places: [] })

const choice = (id: number, name: string): ProjectChoice => ({ id, name, workspaces: [] })

const SHOP = choice(PROJECT, 'shop')

type Lister = (boot: string, filter: ListFilter) => Promise<Answer<Lists>>

type Pager = (project: number, boot: string, filter: ListFilter, after: string) => Promise<Answer<Lists>>

const live =
  (fresh: Lists, kept: Lists = lists([])): Lister =>
  (_boot, filter) =>
    answered(filter.cached === true ? kept : fresh)

const fakes = (
  trackers: Sources = sources(tracker('github')),
  list: Lister = live(lists([ACME_41, ACME_38])),
  projects: ProjectChoice[] = [SHOP],
  page: Pager = () => answered(lists([])),
) => ({
  startProjects: vi.fn<IssueCalls['startProjects']>(() => answered<StartChoices>({ boot: BOOT, projects })),
  issueSources: vi.fn<IssueCalls['issueSources']>((project) => answered({ ...trackers, project })),
  issueList: vi.fn<IssueCalls['issueList']>(list),
  issuePage: vi.fn<IssueCalls['issuePage']>(page),
})

const opened = async (calls = fakes()) => {
  const state = new IssuesState(MACHINE, calls)
  await state.load()
  return { state, calls }
}

const filtersSent = (calls: ReturnType<typeof fakes>) => calls.issueList.mock.calls.map(([, filter]) => filter)

const sent = (cached: boolean, more: Partial<Filters & { query: string }> = {}) => ({
  ...ANY_FILTERS,
  query: '',
  cached,
  ...more,
})

const held = <T>() => {
  const waiting: ((answer: Answer<T>) => void)[] = []
  const call = () => new Promise<Answer<T>>((resolve) => waiting.push(resolve))
  const answer = (index: number, data: T) => waiting[index]?.({ status: 'ok', data })
  const refuse = (index: number, message: string) =>
    waiting[index]?.({ status: 'error', error: { code: 'failed', message } })
  return { call, answer, refuse, waiting }
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('IssuesState trackers', () => {
  it('reads the projects, the trackers of each and lists the issues of the connected ones', async () => {
    const { state, calls } = await opened()
    expect(calls.startProjects).toHaveBeenCalledOnce()
    expect(calls.issueSources).toHaveBeenCalledWith(PROJECT, BOOT)
    expect(state.connected.map((source) => source.source)).toEqual(['github'])
    expect(state.issues).toEqual([found(ACME_41), found(ACME_38)])
    expect(state.loading).toBe(false)
  })

  it('asks to connect a tracker on the machine and lists nothing when none is connected', async () => {
    const missing = tracker('github', { state: 'missing', missing: ['repository'] })
    const failing = tracker('shortcut', { state: 'failing', reason: 'Shortcut rejected the token' })
    const { state, calls } = await opened(fakes(sources(missing, failing)))
    expect(state.connect).toBe(true)
    expect(calls.issueList).not.toHaveBeenCalled()
    expect(state.trackers).toEqual({ kind: 'ready', sources: [missing, failing] })
  })

  it('asks to connect a tracker when the machine has no project open', async () => {
    const { state, calls } = await opened(fakes(sources(tracker('github')), live(lists([])), []))
    expect([state.connect, state.trackers]).toEqual([true, { kind: 'ready', sources: [] }])
    expect(calls.issueSources).not.toHaveBeenCalled()
    expect(calls.issueList).not.toHaveBeenCalled()
  })

  it('is not asking to connect while the trackers are read', () => {
    const state = new IssuesState(MACHINE, fakes())
    expect(state.connect).toBe(false)
    expect(state.trackers).toEqual({ kind: 'loading' })
  })

  it('lists nothing before the trackers are read', async () => {
    const calls = fakes()
    const state = new IssuesState(MACHINE, calls)
    await state.list()
    expect(calls.issueList).not.toHaveBeenCalled()
  })

  it.each<[string, () => Promise<Answer<Sources>>, string]>([
    ['the reason cornercase gives', () => refusal('not a project'), 'not a project'],
    ['that cornercase did not answer', () => refusal('lost', 'unanswered'), CHOICES_UNANSWERED],
    ['what the call threw', () => Promise.reject(new Error('machine down')), 'machine down'],
  ])('says %s when the trackers cannot be read', async (_, answer, reason) => {
    const calls = fakes()
    calls.issueSources.mockImplementation(answer)
    const { state } = await opened(calls)
    expect(state.trackers).toEqual({ kind: 'failed', reason })
    expect(calls.issueList).not.toHaveBeenCalled()
  })

  it('says why when the projects cannot be read, and asks nothing more', async () => {
    const calls = fakes()
    calls.startProjects.mockImplementation(() => refusal('offline'))
    const { state } = await opened(calls)
    expect(state.trackers).toEqual({ kind: 'failed', reason: 'offline' })
    expect([calls.issueSources.mock.calls.length, calls.issueList.mock.calls.length]).toEqual([0, 0])
  })

  it('reads the trackers again on Try again after they failed', async () => {
    const calls = fakes()
    calls.issueSources.mockImplementationOnce(() => refusal('offline'))
    const { state } = await opened(calls)
    await state.retry()
    expect(calls.issueSources).toHaveBeenCalledTimes(2)
    expect(state.issues).toEqual([found(ACME_41), found(ACME_38)])
  })

  it('offers to choose a tracker only with more than one connected', async () => {
    const one = await opened(fakes(sources(tracker('github'), tracker('jira', { state: 'missing' }))))
    const two = await opened(fakes(sources(tracker('github'), tracker('shortcut'))))
    expect([one.state.choosable, two.state.choosable]).toEqual([false, true])
  })
})

const NOTES_12 = {
  ...issue('#12', 'Notes lose their colour'),
  url: 'https://github.com/acme/notes/issues/12',
  updated_at: '2026-11-10T08:00:00Z',
  project: NOTES,
}
const STORY = { ...ENG_42, updated_at: '2026-11-09T12:00:00Z' }

const everywhere = live(lists([ACME_41, STORY, NOTES_12], [listed('github', 2), listed('shortcut', 1)]))

const both = () => fakes(sources(tracker('github'), tracker('shortcut')), everywhere, [SHOP, choice(NOTES, 'notes')])

describe('IssuesState across projects', () => {
  it('reads the trackers of every project', async () => {
    const { calls } = await opened(both())
    expect(calls.issueSources.mock.calls).toEqual([
      [PROJECT, BOOT],
      [NOTES, BOOT],
    ])
  })

  it('lists every project in one issue list, the cache first', async () => {
    const { calls } = await opened(both())
    expect(calls.issueList.mock.calls).toEqual([
      [BOOT, sent(true)],
      [BOOT, sent(false)],
    ])
  })

  it('shows the issues of every project, the newest first, a repository issue with its own project', async () => {
    const { state } = await opened(both())
    expect(state.issues).toEqual([found(NOTES_12), found(STORY), found(ACME_41)])
    expect(state.issues.map(({ project, repository }) => [project, repository])).toEqual([
      [NOTES, true],
      [PROJECT, false],
      [PROJECT, true],
    ])
  })

  it('names each project, or gives its id when it does not know it', async () => {
    const { state } = await opened(both())
    expect([state.projectName(PROJECT), state.projectName(NOTES), state.projectName(99)]).toEqual([
      'shop',
      'notes',
      '99',
    ])
  })

  it('starts an issue of GitHub or GitLab only in its project, and one of a tracker of the account anywhere', async () => {
    const place = (project: number, workspace: number | null, label: string): PlaceInfo => ({
      project,
      workspace,
      label,
      worktree: workspace === null,
    })
    const places = [place(PROJECT, null, 'shop · new worktree'), place(NOTES, 3, 'notes › main')]
    const calls = both()
    calls.issueSources.mockImplementation((project) =>
      answered({ ...sources(tracker('github')), project, places }),
    )
    const { state } = await opened(calls)
    expect([
      state.whereOf({ project: NOTES, repository: false }, 3),
      state.whereOf({ project: NOTES, repository: true }, 3),
      state.whereOf({ project: 99, repository: true }),
    ]).toEqual([
      { project: null, places, workspace: 3 },
      { project: NOTES, places: [places[1]], workspace: 3 },
      { project: 99, places: [], workspace: undefined },
    ])
  })
})

describe('IssuesState filters', () => {
  it.each<[string, Partial<Filters>]>([
    ['closed ones too', { closed: true }],
    ['mine', { mine: true }],
    ['one tracker', { source: 'shortcut' }],
    ['mine, closed ones too, in one tracker', { closed: true, mine: true, source: 'shortcut' }],
  ])('lists %s again', async (_, change) => {
    const { state, calls } = await opened(fakes(sources(tracker('github'), tracker('shortcut'))))
    calls.issueList.mockClear()
    await state.filter(change)
    expect(state.filters).toEqual({ ...ANY_FILTERS, ...change })
    expect(filtersSent(calls)).toEqual([sent(true, change), sent(false, change)])
  })

  it('asks nothing when the filters stay the same', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockClear()
    await state.filter({ closed: false })
    expect(calls.issueList).not.toHaveBeenCalled()
  })

  it('drops the issues of the other filters while the new ones are read', async () => {
    const pending = held<Lists>()
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueList.mockImplementation(pending.call)
    void state.filter({ mine: true })
    expect(state.pages).toBeNull()
    expect(state.loading).toBe(true)
  })

  it('forgets a chosen tracker that is no longer connected', async () => {
    const calls = fakes(sources(tracker('github'), tracker('shortcut')))
    const { state } = await opened(calls)
    await state.filter({ source: 'shortcut' })
    calls.issueSources.mockImplementation(() =>
      answered(sources(tracker('github'), tracker('shortcut', { state: 'failing' }))),
    )
    calls.issueList.mockClear()
    await state.refresh()
    expect(state.filters.source).toBeNull()
    expect(filtersSent(calls).at(-1)).toEqual(sent(false))
  })
})

describe('IssuesState cached then live', () => {
  it('shows the cached issues until the live ones come', async () => {
    const pending = held<Lists>()
    const calls = fakes(sources(tracker('github')), pending.call)
    const state = new IssuesState(MACHINE, calls)
    const loading = state.load()
    await settled()
    pending.answer(0, lists([ACME_38]))
    await settled()
    expect([state.issues, state.loading]).toEqual([[found(ACME_38)], true])
    pending.answer(1, lists([ACME_41, ACME_38]))
    await loading
    expect([state.issues, state.loading]).toEqual([[found(ACME_41), found(ACME_38)], false])
  })

  it('keeps what it shows when the cache is empty', async () => {
    const calls = fakes()
    const { state } = await opened(calls)
    const pending = held<Lists>()
    calls.issueList.mockImplementation(pending.call)
    const reading = state.refresh()
    await settled()
    pending.answer(0, lists([]))
    await settled()
    expect([state.issues, state.loading]).toEqual([[found(ACME_41), found(ACME_38)], true])
    pending.answer(1, lists([ACME_41]))
    await reading
    expect(state.issues).toEqual([found(ACME_41)])
  })

  it('takes an empty live list', async () => {
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueList.mockImplementation(live(lists([]), lists([ACME_41])))
    await state.refresh()
    expect(state.issues).toEqual([])
  })

  it('goes on to the live list when the cache cannot be read', async () => {
    const calls = fakes(sources(tracker('github')), (_boot, filter) =>
      filter.cached === true ? refusal('no cache') : answered(lists([ACME_41])),
    )
    const { state } = await opened(calls)
    expect([state.issues, state.error]).toEqual([[found(ACME_41)], null])
  })

  it('keeps what it shows and says why when the live list fails, and lists again on Try again', async () => {
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueList.mockImplementation((_boot, filter) =>
      filter.cached === true ? answered(lists([])) : refusal('gh failed'),
    )
    await state.refresh()
    expect([state.issues, state.error, state.loading]).toEqual([
      [found(ACME_41), found(ACME_38)],
      'gh failed',
      false,
    ])
    calls.issueList.mockImplementation(live(lists([ACME_38])))
    await state.retry()
    expect([state.issues, state.error]).toEqual([[found(ACME_38)], null])
  })
})

const drained = async () => {
  for (let tick = 0; tick < 20; tick += 1) {
    await Promise.resolve()
  }
}

const waited = async (time = SEARCH_DELAY) => {
  await vi.advanceTimersByTimeAsync(time)
  await drained()
}

describe('IssuesState search', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('asks the trackers after a pause, the cache first, with the words trimmed and the filters kept', async () => {
    const { state, calls } = await opened()
    await state.filter({ closed: true })
    calls.issueList.mockClear()
    state.search('  login page ')
    await waited(SEARCH_DELAY - 1)
    expect([state.query, calls.issueList.mock.calls.length]).toEqual(['  login page ', 0])
    await waited(1)
    const query = 'login page'
    expect(filtersSent(calls)).toEqual([sent(true, { closed: true, query }), sent(false, { closed: true, query })])
  })

  it('asks once, with the last words, when typing goes on within the pause', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockClear()
    state.search('lo')
    await waited(SEARCH_DELAY - 100)
    state.search('login')
    await waited()
    expect(filtersSent(calls)).toEqual([sent(true, { query: 'login' }), sent(false, { query: 'login' })])
  })

  it('asks nothing for the same words again', async () => {
    const { state, calls } = await opened()
    state.search('login')
    await waited()
    calls.issueList.mockClear()
    state.search(' login  ')
    await waited()
    expect(calls.issueList).not.toHaveBeenCalled()
  })

  it('lists without a search once the words are cleared', async () => {
    const { state, calls } = await opened()
    state.search('login')
    await waited()
    calls.issueList.mockClear()
    state.search('   ')
    await waited()
    expect(filtersSent(calls)).toEqual([sent(true), sent(false)])
  })

  it('lists once with the words when a filter is tapped while the search waits', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockClear()
    state.search('login')
    await state.filter({ mine: true })
    await waited()
    expect(filtersSent(calls)).toEqual([
      sent(true, { mine: true, query: 'login' }),
      sent(false, { mine: true, query: 'login' }),
    ])
  })

  it('drops an answer for words it no longer shows', async () => {
    const pending = held<Lists>()
    const { state, calls } = await opened()
    calls.issueList.mockImplementation(pending.call)
    state.search('coupon')
    await waited()
    state.search('theme')
    await waited()
    pending.answer(0, lists([ACME_41]))
    await drained()
    expect(state.pages).toBeNull()
    pending.answer(1, lists([ACME_38]))
    await drained()
    expect(state.issues).toEqual([found(ACME_38)])
  })

  it('shows what the trackers found, with no filter of its own', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockImplementation(live(lists([ACME_38])))
    state.search('coupon')
    await waited()
    expect(state.issues).toEqual([found(ACME_38)])
  })

  it('asks nothing once it is left', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockClear()
    state.search('login')
    state.stop()
    await waited()
    expect(calls.issueList).not.toHaveBeenCalled()
  })
})

const LATER_12 = { ...issue('#12', 'The cart badge lags'), updated_at: '2026-09-14T10:05:00Z', project: NOTES }
const STORY_7 = {
  ...ENG_42,
  key: 'sc-7',
  url: 'https://app.shortcut.com/acme/story/7',
  updated_at: '2026-10-01T10:00:00Z',
}

const PAGED = lists(
  [ACME_41],
  [listed('github', 1, { project: NOTES, next: '100' }), listed('shortcut', 0, { next: 'c2hvcnRjdXQ' })],
)

const paged =
  (more: Partial<ListedInfo> = {}): Pager =>
  (project, _boot, filter) =>
    answered(
      filter.source === 'github'
        ? { project, issues: [LATER_12], sources: [listed('github', 1, { project, ...more })] }
        : { project, issues: [STORY_7], sources: [listed('shortcut', 1)] },
    )

const withPages = (page: Pager = paged()) => fakes(sources(tracker('github')), live(PAGED), [SHOP], page)

describe('IssuesState pages', () => {
  it('offers more once the live answer has a next page, not from the cached one', async () => {
    const pending = held<Lists>()
    const state = new IssuesState(MACHINE, fakes(sources(tracker('github')), pending.call))
    const loading = state.load()
    await settled()
    pending.answer(0, PAGED)
    await settled()
    const cached = state.more
    pending.answer(1, PAGED)
    await loading
    expect([cached, state.more]).toEqual([false, true])
  })

  it('asks each tracker for its next page with the round s filters and search', async () => {
    const calls = withPages()
    const state = new IssuesState(MACHINE, calls)
    state.query = ' login '
    await state.load()
    await state.loadMore()
    const filter = (source: string) => ({ ...sent(false, { query: 'login' }), source })
    expect(calls.issuePage.mock.calls).toEqual([
      [NOTES, BOOT, filter('github'), '100'],
      [PROJECT, BOOT, filter('shortcut'), 'c2hvcnRjdXQ'],
    ])
  })

  it('adds the rows newest first and asks again from each page s own next', async () => {
    const calls = withPages(paged({ next: '200' }))
    const { state } = await opened(calls)
    await state.loadMore()
    expect([state.issues, state.more, state.loadingMore]).toEqual([
      [found(ACME_41), found(STORY_7), found(LATER_12)],
      true,
      false,
    ])
    calls.issuePage.mockClear()
    await state.loadMore()
    expect(calls.issuePage.mock.calls.map(([project, , , after]) => [project, after])).toEqual([[NOTES, '200']])
  })

  it('offers nothing more after the last pages', async () => {
    const { state } = await opened(withPages())
    await state.loadMore()
    expect(state.more).toBe(false)
    expect(state.issues).toHaveLength(3)
  })

  it('says why a page failed and asks it again on the next try', async () => {
    const calls = withPages((project, boot, filter, after) =>
      filter.source === 'github' ? refusal('GitHub is rate limited') : paged()(project, boot, filter, after),
    )
    const { state } = await opened(calls)
    await state.loadMore()
    expect([state.moreFailures, state.more, state.issues]).toEqual([
      [{ source: 'github', name: 'GITHUB', error: 'GitHub is rate limited' }],
      true,
      [found(ACME_41), found(STORY_7)],
    ])
    calls.issuePage.mockClear()
    await state.loadMore()
    expect(calls.issuePage.mock.calls.map(([, , filter, after]) => [filter.source, after])).toEqual([['github', '100']])
  })

  it('takes a page whose tracker failed in its answer as a failed page, keeping its next', async () => {
    const failing = (project: number) =>
      answered({ project, issues: [], sources: [listed('github', 0, { project, error: 'GitHub rate limit' })] })
    const calls = withPages((project, boot, filter, after) =>
      filter.source === 'github' ? failing(project) : paged()(project, boot, filter, after),
    )
    const { state } = await opened(calls)
    await state.loadMore()
    expect([state.moreFailures, state.more, state.failures, state.issues]).toEqual([
      [{ source: 'github', name: 'GITHUB', error: 'GitHub rate limit' }],
      true,
      [],
      [found(ACME_41), found(STORY_7)],
    ])
    calls.issuePage.mockClear()
    await state.loadMore()
    expect(calls.issuePage.mock.calls.map(([project, , , after]) => [project, after])).toEqual([[NOTES, '100']])
  })

  it('names each tracker whose page failed once, and forgets them on the next try', async () => {
    const calls = withPages((project) =>
      answered({ project, issues: [], sources: [listed('github', 0, { error: `down in ${project}` })] }),
    )
    const state = new IssuesState(MACHINE, calls)
    const twice = [PROJECT, NOTES].map((project) => listed('github', 1, { project, next: `${project}` }))
    calls.issueList.mockImplementation(live(lists([ACME_41], twice)))
    await state.load()
    await state.loadMore()
    const first = state.moreFailures
    calls.issuePage.mockImplementation(paged())
    await state.loadMore()
    const once = [{ source: 'github', name: 'GITHUB', error: `down in ${PROJECT}` }]
    expect([first, state.moreFailures]).toEqual([once, []])
  })

  it('asks nothing more while the list or other pages are read', async () => {
    const pending = held<Lists>()
    const calls = withPages(pending.call)
    const { state } = await opened(calls)
    void state.loadMore()
    await state.loadMore()
    expect([calls.issuePage.mock.calls.length, state.loadingMore]).toEqual([2, true])
    calls.issueList.mockImplementation(held<Lists>().call)
    void state.refresh()
    await settled()
    await state.loadMore()
    expect(calls.issuePage).toHaveBeenCalledTimes(2)
  })

  it('drops a page that comes after the filters changed', async () => {
    const pending = held<Lists>()
    const { state } = await opened(withPages(pending.call))
    void state.loadMore()
    await state.filter({ mine: true })
    pending.answer(0, lists([LATER_12]))
    await settled()
    expect([state.issues, state.loadingMore]).toEqual([[found(ACME_41)], false])
  })

  it('drops the pages and the next ones for a new search', async () => {
    vi.useFakeTimers()
    const calls = withPages()
    const { state } = await opened(calls)
    await state.loadMore()
    calls.issueList.mockImplementation(held<Lists>().call)
    state.search('cart')
    await waited()
    vi.useRealTimers()
    expect([state.pages, state.more]).toEqual([null, false])
  })
})

describe('IssuesState local searches', () => {
  const searched = lists(
    [ACME_41],
    [listed('github', 1, { search: 'tracker' }), listed('asana', 0, { search: 'local' })],
  )

  it('names a tracker that cornercase searched for, once the live answer came', async () => {
    const state = new IssuesState(
      MACHINE,
      fakes(sources(tracker('github'), tracker('asana')), live(searched, searched)),
    )
    state.query = 'login'
    await state.load()
    expect(state.searchedHere).toEqual(['ASANA'])
  })

  it('names none without a search', async () => {
    const { state } = await opened(fakes(sources(tracker('github'), tracker('asana')), live(searched)))
    expect(state.searchedHere).toEqual([])
  })

  it('follows the words the rows were listed with, not the words being typed', async () => {
    vi.useFakeTimers()
    const calls = fakes(sources(tracker('github'), tracker('asana')), live(searched, searched))
    const state = new IssuesState(MACHINE, calls)
    state.query = 'login'
    await state.load()
    calls.issueList.mockImplementation(held<Lists>().call)
    state.search('')
    const typing = [state.listedQuery, state.searchedHere]
    await waited()
    vi.useRealTimers()
    expect([typing, state.listedQuery]).toEqual([['login', ['ASANA']], ''])
  })
})

describe('IssuesState partial lists', () => {
  it('lists what came and one failure per tracker that failed, by its name', async () => {
    const failing = listed('shortcut', 0, { error: 'Shortcut rejected the token' })
    const partial = lists([ACME_41], [listed('github', 1), failing])
    const { state } = await opened(fakes(sources(tracker('github'), tracker('shortcut')), live(partial)))
    expect(state.issues).toEqual([found(ACME_41)])
    expect(state.failures).toEqual([{ source: 'shortcut', name: 'SHORTCUT', error: 'Shortcut rejected the token' }])
  })

  it('names a failing tracker it does not know by its id', async () => {
    const partial = lists([], [listed('plane', 0, { error: 'Plane is down' })])
    const { state } = await opened(fakes(sources(tracker('github')), live(partial)))
    expect(state.failures).toEqual([{ source: 'plane', name: 'plane', error: 'Plane is down' }])
  })
})

describe('IssuesState stale answers', () => {
  it('drops a list that comes for filters it no longer shows', async () => {
    const pending = held<Lists>()
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueList.mockImplementation(pending.call)
    const first = state.filter({ mine: true })
    await settled()
    const second = state.filter({ mine: false, closed: true })
    await settled()
    pending.answer(0, lists([ENG_42]))
    await first
    expect(state.pages).toBeNull()
    pending.answer(1, lists([ACME_38]))
    await settled()
    pending.answer(2, lists([ACME_41]))
    await second
    expect(state.issues).toEqual([found(ACME_41)])
  })

  it('drops what comes once it is left', async () => {
    const pending = held<Lists>()
    const state = new IssuesState(MACHINE, fakes(sources(tracker('github')), pending.call))
    const loading = state.load()
    await settled()
    state.stop()
    pending.answer(0, lists([ACME_41]))
    await loading
    expect(state.pages).toBeNull()
    expect(pending.waiting).toHaveLength(1)
    await state.filter({ mine: true })
    expect(pending.waiting).toHaveLength(1)
  })
})

describe('IssuesState reading again', () => {
  const reads = (calls: ReturnType<typeof fakes>) => [
    calls.issueSources.mock.calls.length,
    calls.issueList.mock.calls.length,
  ]

  it('reads nothing more while it stays connected', async () => {
    const { state, calls } = await opened()
    await state.see(true)
    await state.see(true)
    expect(reads(calls)).toEqual([1, 2])
  })

  it('reads the trackers and the list again when the connection comes back', async () => {
    const { state, calls } = await opened()
    await state.see(true)
    await state.see(false)
    await state.see(true)
    expect(reads(calls)).toEqual([2, 4])
  })

  it('keeps the issues it shows while it reads them again', async () => {
    const pending = held<Lists>()
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueList.mockImplementation(pending.call)
    void state.see(false)
    void state.see(true)
    await settled()
    expect([state.issues, state.loading]).toEqual([[found(ACME_41), found(ACME_38)], true])
  })

  it('shows a failed read again as a failure to list, keeping the issues', async () => {
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueSources.mockImplementation(() => refusal('offline'))
    await state.refresh()
    expect(state.trackers.kind).toBe('ready')
    expect([state.issues, state.error]).toEqual([[found(ACME_41), found(ACME_38)], 'offline'])
  })

  it('reads the trackers again on Try again after reading them again failed', async () => {
    const calls = fakes()
    const { state } = await opened(calls)
    calls.issueSources.mockImplementation(() => refusal('offline'))
    await state.refresh()
    calls.issueSources.mockImplementation(() => answered(sources(tracker('github'), tracker('shortcut'))))
    await state.retry()
    expect(state.connected.map((known) => known.source)).toEqual(['github', 'shortcut'])
    expect(state.error).toBeNull()
  })
})

describe('IssuesState and the boot of the server', () => {
  it('asks nothing when the session has no boot', async () => {
    const calls = fakes()
    calls.startProjects.mockImplementation(() => answered<StartChoices>({ boot: null, projects: [SHOP] }))
    const { state } = await opened(calls)
    expect([calls.issueSources.mock.calls, calls.issueList.mock.calls, state.boot]).toEqual([[], [], null])
  })

  it('empties the shown rows when the server restarted, and lists them with the new boot', async () => {
    const { state, calls } = await opened()
    const pending = held<Lists>()
    calls.startProjects.mockImplementation(() => answered<StartChoices>({ boot: 'b2', projects: [SHOP] }))
    calls.issueList.mockImplementation(pending.call)
    const refreshing = state.refresh()
    await settled()
    const shown = [state.issues, state.boot]
    pending.answer(0, lists([]))
    await settled()
    pending.answer(1, lists([ACME_38]))
    await refreshing
    expect([shown, state.issues, calls.issueList.mock.calls.at(-1)?.[0]]).toEqual([[[], 'b2'], [found(ACME_38)], 'b2'])
  })

  it('keeps the shown rows while the boot stays the same', async () => {
    const { state, calls } = await opened()
    calls.issueList.mockImplementation(held<Lists>().call)
    void state.refresh()
    await settled()
    expect(state.issues).toEqual([found(ACME_41), found(ACME_38)])
  })
})

const WANTED = { project: PROJECT, source: 'github', key: '#41', boot: BOOT }

const readIssue = (body: string): ReadIssue => ({
  issue: ACME_41,
  body,
  comments: [{ author: 'linus', created_at: '2026-11-09T10:00:00Z', body: 'Seen on Safari too.' }],
  prompt: `Work on #41: ${body}`,
})

const FIRST = readIssue('The coupon disappears at the last step.')
const SECOND = readIssue('The coupon disappears, steps attached.')

const reader = (answer: ReadCalls['issueRead'] = () => answered(FIRST)) => ({
  issueRead: vi.fn<ReadCalls['issueRead']>(answer),
})

const shown = async (calls = reader()) => {
  const state = new IssueState(MACHINE, WANTED, calls)
  await state.load()
  return { state, calls }
}

describe('IssueState reading', () => {
  it('reads the issue it was asked for', async () => {
    const { state, calls } = await shown()
    expect(calls.issueRead).toHaveBeenCalledWith(PROJECT, BOOT, 'github', '#41')
    expect(state.reading).toEqual({ kind: 'read', read: FIRST })
  })

  it('says it is reading until cornercase answers', () => {
    const pending = held<ReadIssue>()
    const state = new IssueState(MACHINE, WANTED, reader(pending.call))
    void state.load()
    expect(state.reading).toEqual({ kind: 'reading' })
  })

  it.each<[string, () => Promise<Answer<ReadIssue>>, string]>([
    ['the reason cornercase gives', () => refusal('there is no issue #41'), 'there is no issue #41'],
    ['that cornercase did not answer', () => refusal('lost', 'unanswered'), CHOICES_UNANSWERED],
    ['what the call threw', () => Promise.reject(new Error('machine down')), 'machine down'],
  ])('says %s when the issue cannot be read', async (_, answer, reason) => {
    const { state } = await shown(reader(answer))
    expect(state.reading).toEqual({ kind: 'failed', reason })
  })

  it('reads the issue again on Try again', async () => {
    const calls = reader(() => refusal('offline'))
    const { state } = await shown(calls)
    calls.issueRead.mockImplementation(() => answered(FIRST))
    const again = state.retry()
    expect(state.reading).toEqual({ kind: 'reading' })
    await again
    expect(state.reading).toEqual({ kind: 'read', read: FIRST })
  })
})

describe('IssueState stale answers', () => {
  it('drops an answer that arrives after a newer read', async () => {
    const pending = held<ReadIssue>()
    const state = new IssueState(MACHINE, WANTED, reader(pending.call))
    void state.load()
    void state.retry()
    pending.answer(1, SECOND)
    pending.answer(0, FIRST)
    await settled()
    expect(state.reading).toEqual({ kind: 'read', read: SECOND })
  })

  it('drops the answer once the screen left the issue', async () => {
    const pending = held<ReadIssue>()
    const state = new IssueState(MACHINE, WANTED, reader(pending.call))
    void state.load()
    state.stop()
    pending.answer(0, FIRST)
    await settled()
    expect(state.reading).toEqual({ kind: 'reading' })
  })

  it('asks nothing once the screen left the issue', async () => {
    const calls = reader()
    const state = new IssueState(MACHINE, WANTED, calls)
    state.stop()
    await state.load()
    await state.see(true)
    expect(calls.issueRead).not.toHaveBeenCalled()
  })
})

describe('IssueState reading again', () => {
  it.each<[string, boolean[], number]>([
    ['the connection comes back', [true, false, true], 2],
    ['it stays connected', [true, true], 1],
  ])('reads as many times as it should when %s', async (_, seen, times) => {
    const { state, calls } = await shown()
    for (const connected of seen) {
      await state.see(connected)
    }
    expect(calls.issueRead).toHaveBeenCalledTimes(times)
  })

  it('keeps the issue it shows while it reads it again', async () => {
    const pending = held<ReadIssue>()
    const calls = reader()
    const { state } = await shown(calls)
    calls.issueRead.mockImplementation(pending.call)
    await state.see(false)
    void state.see(true)
    expect(state.reading).toEqual({ kind: 'read', read: FIRST })
    pending.answer(0, SECOND)
    await settled()
    expect(state.reading).toEqual({ kind: 'read', read: SECOND })
  })

  it('keeps the issue it shows when reading it again fails', async () => {
    const calls = reader()
    const { state } = await shown(calls)
    calls.issueRead.mockImplementation(() => refusal('offline'))
    await state.see(false)
    await state.see(true)
    expect(state.reading).toEqual({ kind: 'read', read: FIRST })
  })
})
