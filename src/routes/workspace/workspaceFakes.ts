import summary from '../../../crates/core/tests/fixtures/control/changes/v1/summary.json'
import listing from '../../../crates/core/tests/fixtures/control/files/v1/listing.json'
import type {
  Folder_Serialize as Folder,
  Mode,
  PullRead_Serialize as PullRead,
  Summary_Serialize as Summary,
} from '../../lib/bindings'
import { ChangesState } from '../../lib/changes.svelte'
import { FilesState, type Calls } from '../../lib/files.svelte'
import { PullRequestState } from '../../lib/pullRequest.svelte'

export const WORKSPACE = 2

export const ASKED_AT = 1_000_000

export const never = () => new Promise<never>(() => {})

export const FIXTURE = {
  ...summary,
  workspaces: summary.workspaces.map((listed) => ({
    ...listed,
    files: listed.files.map((file) => ({ ...file, staged: null })),
  })),
} as Summary

export const stateWith = (shown: Summary | null, mode: Mode = 'commits') => {
  const state = new ChangesState(1, WORKSPACE, 'b1', { follow: never, unfollow: never, read: never, mark: never }, () => {})
  state.mode = mode
  state.summary = shown
  return state
}

export const [ROOT_FOLDER, MISSING] = listing.folders as Folder[]

const answering =
  (folders: Record<string, Folder>): Calls['list'] =>
  (_workspace, _boot, paths) =>
    Promise.resolve({ status: 'ok', data: { folders: paths.map((path) => folders[path] ?? MISSING) } })

export const unlisted = () =>
  new FilesState(1, listing.workspace, 'b1', { list: never, read: never, search: never, stopSearch: never }, () => {})

export const browsing = async (folders: Record<string, Folder> = { '': ROOT_FOLDER }) => {
  const files = new FilesState(1, listing.workspace, 'b1', { list: answering(folders), read: never, search: never, stopSearch: never }, () => {})
  await files.refresh()
  return files
}

export const pulling = (
  read: PullRead | null = null,
  more: Partial<Pick<PullRequestState, 'loading' | 'failed' | 'askedAt' | 'gone'>> = {},
) => {
  const pull = new PullRequestState(1, WORKSPACE, 'b1', { read: never }, () => {})
  pull.read = read
  pull.askedAt = read === null ? null : ASKED_AT
  Object.assign(pull, more)
  return pull
}
