import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import { TodoState } from '../../lib/todo.svelte'
import { CALLS, LIST, item, never, stateOf } from '../../lib/todoFakes'
import Todo from './Todo.svelte'
import TodoEdit from './TodoEdit.svelte'
import editSource from './TodoEdit.svelte?raw'
import todoSource from './Todo.svelte?raw'
import TodoRow from './TodoRow.svelte'
import rowSource from './TodoRow.svelte?raw'

const screen = (todo: TodoState, connected = true) =>
  render(Todo, { props: { todo, connected, onstart: () => {} } }).body

const listed = async (items = LIST) => {
  const state = await stateOf({ todos: () => Promise.resolve(items) })
  return state
}

const flat = (text: string) => text.replace(/\s+/g, ' ')

const text = (body: string) =>
  body
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

describe('Todo', () => {
  it('titles the screen TODO and offers the field to add an idea', async () => {
    const body = screen(await listed())
    expect(body).toMatch(/<h1 class="title svelte-[\w-]+">TODO<\/h1>/)
    expect(body).toMatch(/<input class="field svelte-[\w-]+" type="text" aria-label="Add an idea" placeholder="Add an idea…" autocomplete="off" enterkeyhint="done"/)
    expect(body).toMatch(/<button class="plus svelte-[\w-]+" type="submit" aria-label="Add" disabled=""/)
  })

  it('lets + add once something is typed', async () => {
    const state = await listed()
    state.draft = 'Ship it'
    expect(screen(state)).toMatch(/<button class="plus svelte-[\w-]+" type="submit" aria-label="Add">/)
  })

  it('turns + into a spinner while the add is on its way', async () => {
    const state = await listed()
    state.draft = 'Ship it'
    state.adding = true
    const body = screen(state)
    expect(body).toMatch(/aria-label="Add" aria-busy="true" disabled="">(<!--[^>]*-->)*<span class="spinner/)
  })

  it('lists the pending items in order, each with its box and its start', async () => {
    const body = screen(await listed())
    const boxes = [...body.matchAll(/role="checkbox" aria-checked="(\w+)" aria-label="([^"]+)"/g)].map(([, on, name]) => [on, name])
    expect(boxes).toEqual([
      ['false', 'Show the order number on the confirmation page'],
      ['false', 'Try the recap at Monday’s stand-up'],
      ['false', 'Clean the old worktrees'],
    ])
    expect(body).toContain('aria-label="Start an agent with: Clean the old worktrees"')
  })

  it('turns the item being edited into a field, with no box, start or edit of its own', async () => {
    const state = await listed()
    state.edit(LIST[0])
    const body = screen(state)
    expect(body).toMatch(/<textarea[^>]*aria-label="Edit the item"[^>]*enterkeyhint="done"[^>]*>Show the order number on the confirmation page<\/textarea>/)
    expect(body).toContain('aria-label="Cancel"')
    expect(body).not.toContain('Edit: Show the order number')
    expect(body).not.toContain('Start an agent with: Show the order number')
    expect(body).toContain('aria-label="Edit: Clean the old worktrees"')
  })

  it('folds the checked items under their count', async () => {
    const body = screen(await listed())
    expect(body).toMatch(/<button class="fold svelte-[\w-]+" type="button" aria-expanded="false" aria-label="Checked off, 2">/)
    expect(text(body)).toContain('Checked off · 2')
    expect(body).not.toContain('Move the forecast cache to Swift 6')
  })

  it('shows the checked items once unfolded, ticked and with no start', async () => {
    const state = await listed()
    state.unfolded = true
    const body = screen(state)
    expect(body).toContain('aria-expanded="true"')
    expect(body).toContain('role="checkbox" aria-checked="true" aria-label="Move the forecast cache to Swift 6"')
    expect(body).not.toContain('Start an agent with: Move the forecast cache')
  })

  it('rests the box of a checked item while it is put back', async () => {
    const state = await stateOf({ todoCheck: never })
    state.unfolded = true
    void state.check(LIST[3])
    expect(screen(state)).toMatch(/aria-checked="false" aria-label="Move the forecast cache to Swift 6" disabled=""/)
  })

  it('has no fold with nothing checked', async () => {
    expect(screen(await listed([item(1, 'Ship it')]))).not.toContain('class="fold')
  })

  it('says the list is being read before it comes', () => {
    const body = screen(new TodoState(1, { ...CALLS, todos: never }, () => {}))
    expect(body).toMatch(/<p class="note svelte-[\w-]+"><span class="spinner[^]*?<\/span>(<!--[^>]*-->)*Getting the list…<\/p>/)
  })

  it('says nothing about the list while not connected and never read', () => {
    const body = screen(new TodoState(1, CALLS, () => {}), false)
    expect(body).not.toContain('Getting the list')
    expect(body).toContain('Not connected to the machine. What you type stays here until it connects.')
  })

  it('keeps the last list while not connected, with its controls resting', async () => {
    const state = await listed()
    state.draft = 'Ship it'
    const body = screen(state, false)
    expect(body).toContain('Not connected to the machine.')
    expect(body).toMatch(/aria-label="Add" disabled=""/)
    expect(body).toMatch(/aria-label="Show the order number on the confirmation page" disabled=""/)
    expect(body).toMatch(/aria-label="Start an agent with: Clean the old worktrees" disabled=""/)
    expect(body).toContain('value="Ship it"')
  })

  it('says the list is empty', async () => {
    expect(text(screen(await listed([])))).toContain('Nothing on the list yet.')
  })

  it('says nothing is left to do over what was checked off', async () => {
    const body = text(screen(await listed([item(6, 'Ship it', true)])))
    expect(body).toContain('Nothing left to do. Checked off · 1')
  })

  it('tells why the add failed, to readers too', async () => {
    const state = await listed()
    state.addError = 'the todo needs a text'
    expect(screen(state)).toMatch(/<p class="error svelte-[\w-]+" role="alert">the todo needs a text<\/p>/)
  })

  it('ends with the foot, the start drawn as an icon', async () => {
    const body = screen(await listed())
    expect(text(body)).toContain('The same list as on the machine. opens Start with the item as the prompt.')
    expect(body).toMatch(/<span class="play svelte-[\w-]+"><svg[^>]*width="12"[^]*?<path d="M6 3 20 12 6 21 6 3">/)
  })

  it.each([
    'onsubmit={submit}',
    'event.preventDefault() if (connected) { void todo.add() }',
    'bind:value={todo.draft} oninput={() => (todo.addError = null)}',
    'onmousedown={(event) => event.preventDefault()}',
    'onclick={() => (todo.unfolded = !todo.unfolded)}',
    "<Icon name={todo.unfolded ? 'chevron-down' : 'chevron-right'} size={16} />",
    '{#each pending as item (item.id)}',
    '{#each checked as item (item.id)}',
    'const start = (item: TodoItem) => () => onstart(item.text)',
    'const save = (item: TodoItem) => () => { if (connected) { void todo.saveEdit(item.id) } }',
    'onsave={save(item)} oncancel={() => todo.cancelEdit()}',
    'onedit={() => todo.edit(item)}',
    'padding: calc(var(--below) + var(--inset)) var(--gutter) 40px;',
    'min-height: 44px; margin: 0 0 10px;',
    'border: 1px solid var(--edge); border-radius: var(--radius-control); background: var(--field);',
    '.add:focus-within { border-color: var(--accent);',
    'width: 34px; height: 34px; padding: 0; border: 0; border-radius: 6px; background: var(--brand); color: var(--on-brand);',
    'color: var(--muted); font: inherit; font-size: 14px; font-weight: 600;',
    '.foot { margin: auto 0 0; padding-top: 16px; color: var(--muted); font-size: 14px; }',
    '.play :global(svg) { fill: currentColor; }',
    '.fold { display: flex; align-items: center; gap: var(--gap); min-height: 44px; padding: 0;',
  ])('holds %s', (held) => {
    expect(flat(todoSource)).toContain(held)
  })
})

describe('TodoRow', () => {
  const row = (ticked: boolean, onstart?: () => void) =>
    render(TodoRow, { props: { item: LIST[0], ticked, resting: false, oncheck: () => {}, onedit: () => {}, onstart } }).body

  it('draws an empty ring for a pending item', () => {
    expect(row(false, () => {})).toMatch(/<span class="ring svelte-[\w-]+">(<!--[^>]*-->)*<\/span>/)
  })

  it('draws the check in the ring and hides the start, keeping its room, once ticked', () => {
    const body = row(true, () => {})
    expect(body).toMatch(/<li class="row svelte-[\w-]+ ticked">/)
    expect(body).toContain('<path d="M20 6 9 17l-5-5"></path>')
    expect(body).toMatch(/<button class="start svelte-[\w-]+ hidden" type="button" aria-label="Start an agent with: [^"]+" disabled=""/)
  })

  it('edits on a tap on its text', () => {
    expect(row(false)).toMatch(/<button class="text svelte-[\w-]+" type="button" aria-label="Edit: Show the order number on the confirmation page">/)
    expect(flat(rowSource)).toContain('disabled={resting} onclick={onedit}')
  })

  it('has no start without a way to start', () => {
    expect(row(false)).not.toContain('class="start')
  })

  it.each([
    '.row { box-sizing: border-box; display: flex; align-items: center; gap: 1px; min-height: 52px;',
    'padding: 4px calc(var(--gutter) - 8px) 4px calc(var(--gutter) - 11px);',
    ':global(html.pointing) .box:hover:not(:disabled), :global(html.pointing) .text:hover:not(:disabled), :global(html.pointing) .start:hover:not(:disabled) {',
    'border-bottom: 1px solid var(--border);',
    'width: 22px; height: 22px; border: 1.5px solid var(--faint); border-radius: 50%;',
    '.ticked .ring { border-color: var(--done); background: var(--done); color: var(--glass); }',
    'font-size: 16px; line-height: 21px;',
    '.ticked .text { color: var(--muted); text-decoration: line-through; }',
    '.start { color: var(--accent); }',
    '.start.hidden { visibility: hidden; }',
    'width: 44px; height: 44px;',
    'ontouchstart={() => {}}',
  ])('holds %s', (held) => {
    expect(flat(rowSource)).toContain(held)
  })
})

describe('TodoEdit', () => {
  const edit = (error: string | null) =>
    render(TodoEdit, { props: { draft: 'Ship it', error, onsave: () => {}, oncancel: () => {} } }).body

  it('says why the edit was not saved, to readers too', () => {
    expect(edit('busy')).toMatch(/<p class="error svelte-[\w-]+" role="alert">busy<\/p>/)
    expect(edit(null)).not.toContain('role="alert"')
  })

  it.each([
    '{@attach focused}',
    "if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) { return }",
    "close(event.key === 'Enter' ? onsave : oncancel)",
    'closed = true how() setTimeout(() => (closed = false))',
    'if (!closed && document.activeElement !== event.target) { setTimeout(onsave) }',
    'onmousedown={(event) => event.preventDefault()} onclick={() => close(oncancel)}',
  ])('holds %s', (held) => {
    expect(flat(editSource)).toContain(held)
  })
})
