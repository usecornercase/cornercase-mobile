import { describe, expect, it } from 'vitest'
import type {
  IssueInfo_Serialize as IssueInfo,
  ListedInfo_Serialize as ListedInfo,
  Lists_Serialize as Lists,
  PlaceInfo_Serialize as PlaceInfo,
  SourceInfo_Serialize as SourceInfo,
  Sources_Serialize as Sources,
} from './bindings'
import { LIMIT, failed, gathered, limited, nextOf, placesIn, searchedHere, standing } from './issueSweep'

const SHOP = 4
const NOTES = 8
const BLOG = 9

const tracker = (source: string, more: Partial<SourceInfo> = {}): SourceInfo => ({
  source,
  name: source.toUpperCase(),
  repository: source === 'github' || source === 'gitlab',
  state: 'connected',
  missing: [],
  reason: null,
  ...more,
})

const unrepo = tracker('github', { state: 'missing', missing: ['repository'] })

const answer = (project: number, ...trackers: SourceInfo[]): Sources => ({ project, sources: trackers, places: [] })

const place = (project: number, workspace: number | null, label: string): PlaceInfo => ({
  project,
  workspace,
  label,
  worktree: workspace === null,
})

const repositoryOf = (source: string) => source === 'github' || source === 'gitlab'

const issue = (
  source: string,
  key: string,
  updated: string,
  url = `https://example.com/${source}/${key}`,
  project: number | null = null,
): IssueInfo => ({
  source,
  key,
  title: `Issue ${key}`,
  url,
  state: 'open',
  closed: false,
  labels: [],
  author: 'grace',
  updated_at: updated,
  branch: `issue-${key}`,
  project,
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

const page = (project: number, issues: IssueInfo[], sources = [listed('github', issues.length)]): Lists => ({
  project,
  issues,
  sources,
})

const inProject = (project: number, source: string, key: string, updated: string, url?: string) =>
  issue(source, key, updated, url, repositoryOf(source) ? project : null)

const listedIn = (project: number, source: string, issues: IssueInfo[]) =>
  page(
    project,
    issues.map((one) => ({ ...one, project: repositoryOf(source) ? project : null })),
  )

const keysOf = (found: { key: string; project: number }[]) => found.map(({ key, project }) => `${key}@${project}`)

describe('each tracker', () => {
  it('is shown once, in the order they first come, connected if it is in some project', () => {
    const github = tracker('github')
    const shortcut = tracker('shortcut')
    const answers = [answer(SHOP, unrepo, shortcut), answer(NOTES, github, shortcut), answer(BLOG, github)]
    expect(standing(answers)).toEqual([github, shortcut])
  })

  it('is shown as it is in a repository when no project has it connected', () => {
    const signedOut = tracker('github', { state: 'missing', missing: ['gh'] })
    const token = tracker('shortcut', { state: 'missing', missing: ['token'] })
    expect(standing([answer(SHOP, unrepo, token), answer(NOTES, signedOut, token)])).toEqual([signedOut, token])
  })

  it('is shown where it misses least', () => {
    const both = tracker('gitlab', { state: 'missing', missing: ['host', 'token'] })
    const token = tracker('gitlab', { state: 'missing', missing: ['token'] })
    const nowhere = tracker('gitlab', { state: 'missing', missing: ['repository'] })
    expect(standing([answer(SHOP, both), answer(NOTES, token), answer(BLOG, nowhere)])).toEqual([token])
  })

  it('is shown as in the first project when two miss as much', () => {
    const first = tracker('jira', { state: 'failing', reason: '401' })
    const second = tracker('jira', { state: 'failing', reason: '500' })
    expect(standing([answer(SHOP, first), answer(NOTES, second)])).toEqual([first])
  })

  it('keeps a tracker failing everywhere next to a connected one', () => {
    const failing = tracker('github', { state: 'failing', reason: 'gh is signed out' })
    const shortcut = tracker('shortcut')
    expect(standing([answer(SHOP, failing, shortcut), answer(NOTES, failing)])).toEqual([failing, shortcut])
  })

  it('is none without projects', () => {
    expect(standing([])).toEqual([])
  })
})

describe('the places', () => {
  it('are each place once, in the order they first come', () => {
    const worktree = place(SHOP, null, 'shop · new worktree')
    const main = place(NOTES, 3, 'notes › main')
    const answers = [
      { ...answer(SHOP), places: [worktree, main] },
      { ...answer(NOTES), places: [worktree, main, { ...main, label: 'shown again' }] },
      { ...answer(BLOG), places: [place(NOTES, 5, 'notes › draft')] },
    ]
    expect(placesIn(answers)).toEqual([worktree, main, place(NOTES, 5, 'notes › draft')])
  })
})

describe('the gathered issues', () => {
  it('are the newest first, a repository issue with its own project and an account tracker issue with the answer s', () => {
    const story = issue('shortcut', 'sc-7', '2026-11-08T10:00:00Z')
    const bug = inProject(NOTES, 'github', '#41', '2026-11-09T10:00:00Z')
    const theme = inProject(BLOG, 'github', '#38', '2026-11-07T10:00:00Z')
    expect(gathered([page(SHOP, [story, bug, theme])])).toEqual([
      { ...bug, project: NOTES, repository: true },
      { ...story, project: SHOP, repository: false },
      { ...theme, project: BLOG, repository: true },
    ])
  })

  it('merge the later pages newest first', () => {
    const first = inProject(SHOP, 'github', '#41', '2026-11-09T10:00:00Z')
    const later = inProject(SHOP, 'github', '#12', '2026-09-14T10:00:00Z')
    const story = issue('shortcut', 'sc-7', '2026-10-01T10:00:00Z')
    const found = gathered([page(SHOP, [first, later]), page(SHOP, [story])])
    expect(keysOf(found)).toEqual([`#41@${SHOP}`, `sc-7@${SHOP}`, `#12@${SHOP}`])
  })

  it('show an issue of a repository opened as two projects once, with the first project', () => {
    const url = 'https://github.com/acme/shop/issues/41'
    const bug = (project: number) => inProject(project, 'github', '#41', '2026-11-09T10:00:00Z', url)
    expect(keysOf(gathered([page(SHOP, [bug(SHOP), bug(NOTES)])]))).toEqual([`#41@${SHOP}`])
  })

  it('show an issue that comes on two pages once, the first time', () => {
    const bug = inProject(SHOP, 'github', '#41', '2026-11-09T10:00:00Z')
    const again = { ...bug, title: 'Renamed since' }
    expect(gathered([page(SHOP, [bug]), page(SHOP, [again])]).map(({ title }) => title)).toEqual(['Issue #41'])
  })

  it('keep the same number in two repositories apart', () => {
    const shop = inProject(SHOP, 'github', '#12', '2026-11-09T10:00:00Z', 'https://github.com/acme/shop/issues/12')
    const notes = inProject(NOTES, 'github', '#12', '2026-11-08T10:00:00Z', 'https://github.com/acme/notes/issues/12')
    expect(keysOf(gathered([page(SHOP, [shop, notes])]))).toEqual([`#12@${SHOP}`, `#12@${NOTES}`])
  })

  it('tell issues without a url apart by tracker, key and project', () => {
    const bug = (project: number) => inProject(project, 'github', '#41', '2026-11-09T10:00:00Z', '')
    const twice = gathered([page(SHOP, [bug(SHOP), bug(SHOP), bug(NOTES)])])
    const story = { ...bug(SHOP), source: 'gitlab' }
    const other = gathered([page(SHOP, [bug(SHOP), story])])
    expect([keysOf(twice), other.map(({ source }) => source)]).toEqual([
      [`#41@${SHOP}`, `#41@${NOTES}`],
      ['github', 'gitlab'],
    ])
  })

  it('keep the order they came in when updated at the same time', () => {
    const one = issue('linear', 'ENG-1', '2026-11-09T10:00:00Z')
    const two = issue('linear', 'ENG-2', '2026-11-09T10:00:00Z')
    expect(keysOf(gathered([page(SHOP, [one, two])]))).toEqual([`ENG-1@${SHOP}`, `ENG-2@${SHOP}`])
  })

  it.each<[string, [string, string], [string, string]]>([
    ["Jira's offset without a colon", ['github', '2026-11-09T09:45:00Z'], ['jira', '2026-11-09T10:30:00.000+0100']],
    ['milliseconds next to whole seconds', ['gitlab', '2026-11-09T10:00:00.123Z'], ['github', '2026-11-09T10:00:00Z']],
    ['an offset with a colon', ['linear', '2026-11-09T05:30:00-05:00'], ['github', '2026-11-09T10:15:00Z']],
  ])('are ordered by the instant they were updated, with %s', (_, [newSource, newer], [oldSource, older]) => {
    const old = listedIn(SHOP, oldSource, [issue(oldSource, 'OLD', older)])
    const found = gathered([old, listedIn(NOTES, newSource, [issue(newSource, 'NEW', newer)])])
    expect(keysOf(found)).toEqual([`NEW@${NOTES}`, `OLD@${SHOP}`])
  })

  it('put an issue whose time cannot be read last', () => {
    const unread = issue('plane', 'WEB-2', 'yesterday')
    const dated = inProject(NOTES, 'github', '#41', '2026-11-09T10:00:00Z')
    expect(keysOf(gathered([page(SHOP, [unread, dated])]))).toEqual([`#41@${NOTES}`, `WEB-2@${SHOP}`])
  })

  it('are none when nothing was listed', () => {
    expect(gathered([])).toEqual([])
  })
})

describe('the failures', () => {
  it('show a tracker that failed in every project once, with its first error', () => {
    const jira = (project: number, error: string) => page(project, [], [listed('jira', 0, { error })])
    expect(failed([jira(SHOP, '401'), jira(NOTES, '500')])).toEqual([{ source: 'jira', error: '401' }])
  })

  it('leave out the trackers that answered', () => {
    const both = page(SHOP, [], [listed('github', 3), listed('shortcut', 0, { error: 'timed out' })])
    expect(failed([both])).toEqual([{ source: 'shortcut', error: 'timed out' }])
  })
})

describe('the next pages', () => {
  it('are asked of a repository tracker in its own project', () => {
    const answer = page(SHOP, [], [listed('github', 100, { project: NOTES, next: '100' })])
    expect(nextOf(answer)).toEqual([{ source: 'github', project: NOTES, after: '100' }])
  })

  it('are asked of an account tracker in the project the answer names', () => {
    const answer = page(SHOP, [], [listed('shortcut', 25, { next: 'c2hvcnRjdXQ' })])
    expect(nextOf(answer)).toEqual([{ source: 'shortcut', project: SHOP, after: 'c2hvcnRjdXQ' }])
  })

  it('are none for the trackers that listed everything', () => {
    const answer = page(SHOP, [], [listed('github', 3, { project: SHOP }), listed('linear', 0)])
    expect(nextOf(answer)).toEqual([])
  })
})

describe('the local searches', () => {
  it('name each tracker that cornercase searched for, once', () => {
    const local = (project: number | null) => listed('asana', 1, { search: 'local', project })
    const answer = page(SHOP, [], [listed('github', 1, { search: 'tracker' }), local(null), local(NOTES)])
    expect(searchedHere(answer)).toEqual(['asana'])
  })

  it('are none when every tracker searched on its own or none was asked to', () => {
    const answer = page(SHOP, [], [listed('github', 1, { search: 'tracker' }), listed('linear', 1)])
    expect(searchedHere(answer)).toEqual([])
  })
})

describe('the limiter', () => {
  const gate = () => {
    let open = () => {}
    const opened = new Promise<void>((resolve) => {
      open = resolve
    })
    return { opened, open }
  }

  it('runs at most four at a time and starts the next as one ends', async () => {
    const gates = Array.from({ length: 6 }, gate)
    const started: number[] = []
    const tasks = gates.map((one, at) => async () => {
      started.push(at)
      await one.opened
      return at * 10
    })
    const all = limited(tasks)
    const atFirst = [...started]
    gates[2].open()
    await gates[2].opened
    await Promise.resolve()
    const afterOne = [...started]
    gates.forEach((one) => one.open())
    expect([LIMIT, atFirst, afterOne, await all]).toEqual([4, [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 10, 20, 30, 40, 50]])
  })

  it('takes another limit', async () => {
    const started: number[] = []
    const tasks = [0, 1, 2].map((at) => async () => {
      started.push(at)
      await new Promise<void>(() => {})
      return at
    })
    void limited(tasks, 1)
    await Promise.resolve()
    expect(started).toEqual([0])
  })

  it('answers nothing for no tasks', async () => {
    expect(await limited([])).toEqual([])
  })
})
