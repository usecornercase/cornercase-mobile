import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { CLOSED, type ChangesState } from '../../lib/changes.svelte'
import type { FilesState } from '../../lib/files.svelte'
import type { WorkspaceTab } from '../../lib/router.svelte'
import Workspace from './Workspace.svelte'
import workspaceSource from './Workspace.svelte?raw'
import { browsing, FIXTURE, stateWith, unlisted } from './workspaceFakes'

const draw = (tab: WorkspaceTab, changes: ChangesState, files: FilesState = unlisted()) =>
  render(Workspace, {
    props: {
      title: 'shop › login',
      tab,
      changes,
      files,
      backTo: 'Fix the login',
      onback: () => {},
      ontab: () => {},
      onchange: () => {},
      onfile: () => {},
    },
  }).body

const flat = (text: string) => text.replace(/\s+/g, ' ')

const TOTALS =
  /<div class="end svelte-[\w-]+">(<!--[^>]*-->)*<p class="totals svelte-[\w-]+"><span class="plus svelte-[\w-]+">\+12<\/span> <span class="minus svelte-[\w-]+">−9<\/span>/

const tabs = (body: string) =>
  [
    ...body.matchAll(
      /<button class="action[^"]*" type="button" aria-pressed="(\w+)"[^>]*>\s*(\w+)\s*(?:<!--[^>]*-->)*(?:<span class="count[^"]*">(\d+)<\/span>)?/g,
    ),
  ].map(([, pressed, words, count]) => [words, pressed, count ?? null])

describe('Workspace', () => {
  it('goes back to the chat from the shared bar, with the title in the centre', () => {
    const body = draw('changes', stateWith(FIXTURE))
    expect(body).toMatch(/<div class="bar ios svelte-[\w-]+ fixed topmost column"[^]*?aria-label="Back to Fix the login"/)
    expect(body).toMatch(/<div class="center svelte-[\w-]+">(<!--[^>]*-->)*<h1 class="title svelte-[\w-]+">shop › login<\/h1>/)
  })

  it('shows the totals at the right on the Changes tab once listed, and none on the Files tab nor before', () => {
    expect(draw('changes', stateWith(FIXTURE))).toMatch(TOTALS)
    expect(draw('files', stateWith(FIXTURE))).not.toContain('class="totals')
    expect(draw('changes', stateWith(null))).not.toContain('class="totals')
  })

  it("offers the two tabs as a group, the route's tab pressed, Changes counting the files it lists", () => {
    const body = draw('changes', stateWith(FIXTURE))
    expect(body).toMatch(/<div class="actions svelte-[\w-]+" role="group" aria-label="What to show">/)
    expect(tabs(body)).toEqual([
      ['Changes', 'true', '3'],
      ['Files', 'false', null],
    ])
    expect(tabs(draw('files', stateWith(FIXTURE)))).toEqual([
      ['Changes', 'false', '3'],
      ['Files', 'true', null],
    ])
  })

  it('counts nothing while the summary is on its way or lists nothing', () => {
    expect(draw('changes', stateWith(null))).not.toContain('class="count')
    expect(draw('changes', stateWith({ ...FIXTURE, workspaces: [] }))).not.toContain('class="count')
  })

  it('draws the modes and the rows on the Changes tab, and the search and the tree on the Files tab', async () => {
    const files = await browsing()
    const changes = draw('changes', stateWith(FIXTURE), files)
    expect(changes).toContain('aria-label="Mode"')
    expect(changes).toContain('<span dir="ltr">Cargo.lock</span>')
    expect(changes).not.toContain('type="search"')
    const tree = draw('files', stateWith(FIXTURE), files)
    expect(tree).toContain('aria-label="Search files"')
    expect(tree).toMatch(/<span class="name svelte-[\w-]+">notes\.txt<\/span>/)
    expect(tree).not.toContain('aria-label="Mode"')
  })

  it.each([
    ['the changes', true, false],
    ['the files', false, true],
  ])('leaves only the notice and the way back once %s find the workspace closed', async (_, changesGone, filesGone) => {
    const changes = stateWith(FIXTURE)
    const files = await browsing()
    changes.gone = changesGone
    files.gone = filesGone
    const body = draw('files', changes, files)
    expect([...body.matchAll(/<p class="note svelte-[\w-]+">(.*?)<\/p>/g)].map((m) => m[1])).toEqual([`${CLOSED}.`])
    expect(body).not.toContain('role="group"')
    expect(body).not.toContain('type="search"')
    expect(body).toContain('aria-label="Back to Fix the login"')
  })

  it('hands the tab, a diff and a file out to the router', () => {
    const source = flat(workspaceSource)
    expect(source).toContain('<NavBar {backTo} {title} {onback} topmost measure="column"> {#snippet right()}')
    expect(source).toContain('options={TABS} counts={{ changes: changed }} bind:value={() => tab, ontab} />')
    expect(source).toContain('<Changes {changes} onopen={onchange} />')
    expect(source).toContain('<Files {files} onopen={onfile} />')
    expect(source).toContain('.totals { margin: 0; padding-right: var(--inset); font-variant-numeric: tabular-nums; white-space: nowrap; }')
  })
})
