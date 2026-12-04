import type {
  IssueInfo_Serialize as IssueInfo,
  Lists_Serialize as Lists,
  PlaceInfo_Serialize as PlaceInfo,
  SourceInfo_Serialize as SourceInfo,
  Sources_Serialize as Sources,
} from './bindings'

export type Found = Omit<IssueInfo, 'project'> & { project: number; repository: boolean }

export type Failed = { source: string; error: string }

export type Next = { source: string; project: number; after: string }

export const LIMIT = 4

const firstBy = <T>(items: T[], keyOf: (item: T) => string) => {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = keyOf(item)
    const fresh = !seen.has(key)
    seen.add(key)
    return fresh
  })
}

const inRepository = (tracker: SourceInfo) => !tracker.missing.includes('repository')

const closer = (one: SourceInfo, other: SourceInfo) =>
  inRepository(one) === inRepository(other) ? one.missing.length < other.missing.length : inRepository(one)

const best = (trackers: SourceInfo[], source: string) => {
  const same = trackers.filter((tracker) => tracker.source === source)
  const nearest = same.reduce((at, tracker) => (closer(tracker, at) ? tracker : at))
  return same.find((tracker) => tracker.state === 'connected') ?? nearest
}

export const standing = (answers: Sources[]): SourceInfo[] => {
  const every = answers.flatMap((answer) => answer.sources)
  return firstBy(every, (tracker) => tracker.source).map((tracker) => best(every, tracker.source))
}

const samePlace = (place: PlaceInfo) => `${place.project}\n${place.workspace}`

export const placesIn = (answers: Sources[]): PlaceInfo[] =>
  firstBy(answers.flatMap((answer) => answer.places), samePlace)

const sameIssue = (found: Found) =>
  found.url !== '' ? found.url : `${found.source}\n${found.key}\n${found.project}`

const instant = (at: string) => {
  const time = Date.parse(at.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
  return Number.isNaN(time) ? 0 : time
}

const newestFirst = (one: Found, other: Found) => instant(other.updated_at) - instant(one.updated_at)

const foundIn = (page: Lists): Found[] =>
  page.issues.map((issue) => ({ ...issue, project: issue.project ?? page.project, repository: issue.project !== null }))

export const gathered = (pages: Lists[]): Found[] => firstBy(pages.flatMap(foundIn), sameIssue).sort(newestFirst)

export const failed = (pages: Lists[]): Failed[] =>
  firstBy(
    pages.flatMap((page) => page.sources).flatMap(({ source, error }) => (error === null ? [] : [{ source, error }])),
    (failure) => failure.source,
  )

export const nextOf = (page: Lists): Next[] =>
  page.sources.flatMap((listed) =>
    listed.next === null
      ? []
      : [{ source: listed.source, project: listed.project ?? page.project, after: listed.next }],
  )

export const refusedPage = (page: Lists, source: string): string | null =>
  page.sources.find((listed) => listed.source === source && listed.error !== null)?.error ?? null

export const searchedHere = (page: Lists): string[] =>
  firstBy(
    page.sources.filter((listed) => listed.search === 'local').map((listed) => listed.source),
    (source) => source,
  )

export const limited = async <T>(tasks: (() => Promise<T>)[], limit = LIMIT): Promise<T[]> => {
  const results: T[] = []
  let next = 0
  const work = async () => {
    while (next < tasks.length) {
      const at = next++
      results[at] = await tasks[at]()
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, work))
  return results
}
