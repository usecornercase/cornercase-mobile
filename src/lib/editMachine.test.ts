import { untrack } from 'svelte'
import { describe, expect, it, vi } from 'vitest'
import type { CommandError, MachineView_Serialize, MergeView } from './bindings'
import { EditMachine, type EditCalls } from './editMachine.svelte'
import { NAME_EMPTY, NAME_TAKEN, NO_CODE } from './machineForm'

vi.mock('svelte', async (actual) => ({ ...(await actual<object>()), untrack: vi.fn((read: () => unknown) => read()) }))

const URL_TEXT = 'wss://100.64.0.3:9000/?code=4f9a&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO'

const ROUTES = ['ws://studio.lan:9000/', 'ws://192.168.1.20:9000/']

const studio = (routes = ROUTES): MachineView_Serialize => ({
  id: 3,
  name: 'Studio',
  routes: routes.map((url) => ({ kind: 'cli', url, has_token: true })),
  last_route: null,
  demo: false,
})

const MERGED: MergeView = { added: ['ws://100.64.0.3:9000/'], token_updated: false, skipped: [] }

const ok = <T>(data: T) => Promise.resolve({ status: 'ok' as const, data })

const done = () => ok(null)

const refused = (error: CommandError) => Promise.resolve({ status: 'error' as const, error })

const gate = <T>(data: T) => {
  let open: () => void = () => {}
  const promise = new Promise<void>((resolve) => (open = resolve))
  return { promise: promise.then(() => ({ status: 'ok' as const, data })), open }
}

const calls = (overrides: Partial<EditCalls> = {}) => ({
  machineRename: vi.fn(overrides.machineRename ?? done),
  machineMerge: vi.fn(overrides.machineMerge ?? (() => ok(MERGED))),
  machineRouteRemove: vi.fn(overrides.machineRouteRemove ?? done),
  machineRouteMove: vi.fn(overrides.machineRouteMove ?? done),
  machineRemove: vi.fn(overrides.machineRemove ?? done),
  machineFormClosed: vi.fn(overrides.machineFormClosed ?? (() => Promise.resolve())),
})

const editor = (overrides: Partial<EditCalls> = {}, machine = studio()) => {
  const commands = calls(overrides)
  const onchanged = vi.fn(() => Promise.resolve())
  const onremoved = vi.fn(() => Promise.resolve())
  const tell = vi.fn()
  const edit = new EditMachine(commands, () => machine, onchanged, onremoved, tell)
  return { edit, commands, onchanged, onremoved, tell }
}

describe('EditMachine as a lazy default of its screen', () => {
  it('reads the saved name without tracking the machine, so the reload on opening keeps the form', () => {
    const machine = () => studio()
    const edit = new EditMachine(calls(), machine, vi.fn(), vi.fn(), vi.fn())
    expect(untrack).toHaveBeenCalledWith(machine)
    expect(edit.name).toBe('Studio')
  })
})

describe('EditMachine renaming', () => {
  it('starts from the saved name and holds a name left as it is', async () => {
    const { edit, commands } = editor()
    expect(edit.name).toBe('Studio')
    expect(edit.unchanged).toBe(true)
    edit.name = ' Studio '
    await edit.rename([])
    expect(commands.machineRename).not.toHaveBeenCalled()
  })

  it('renames to the trimmed name, then reloads the machines', async () => {
    const { edit, commands, onchanged } = editor()
    edit.name = ' Office '
    await edit.rename(['Desk'])
    expect(commands.machineRename.mock.calls).toEqual([[3, 'Office']])
    expect(onchanged).toHaveBeenCalledOnce()
    expect([edit.nameError, edit.formError, edit.busy]).toEqual([null, null, false])
  })

  it.each([
    ['empty', '  ', NAME_EMPTY],
    ['of another machine', ' desk ', NAME_TAKEN],
  ])('refuses a name %s under the field without asking', async (_, name, error) => {
    const { edit, commands, onchanged } = editor()
    edit.name = name
    await edit.rename(['Desk'])
    expect(edit.nameError).toBe(error)
    expect(commands.machineRename).not.toHaveBeenCalled()
    expect(onchanged).not.toHaveBeenCalled()
  })

  it.each<[string, CommandError, 'nameError' | 'formError']>([
    ['a name error under the field', { code: 'name_taken', message: 'the name is taken' }, 'nameError'],
    ['any other under the page', { code: 'store', message: 'the disk is full' }, 'formError'],
  ])('puts %s, reloading nothing', async (_, error, field) => {
    const { edit, onchanged } = editor({ machineRename: () => refused(error) })
    edit.name = 'Office'
    await edit.rename([])
    expect(edit[field]).toBe(error.message)
    expect([edit.busy, onchanged.mock.calls.length]).toEqual([false, 0])
  })
})

describe('EditMachine routes', () => {
  it('moves a route up or down, then reloads the machines', async () => {
    const { edit, commands, onchanged } = editor()
    await edit.move(ROUTES[1], 'up')
    await edit.move(ROUTES[0], 'down')
    expect(commands.machineRouteMove.mock.calls).toEqual([
      [3, ROUTES[1], 'up'],
      [3, ROUTES[0], 'down'],
    ])
    expect(onchanged).toHaveBeenCalledTimes(2)
  })

  it('removes a route, then reloads the machines', async () => {
    const { edit, commands, onchanged } = editor()
    await edit.remove(ROUTES[0])
    expect(commands.machineRouteRemove.mock.calls).toEqual([[3, ROUTES[0]]])
    expect(onchanged).toHaveBeenCalledOnce()
  })

  it('never removes the last route', async () => {
    const { edit, commands } = editor({}, studio([ROUTES[0]]))
    await edit.remove(ROUTES[0])
    expect(commands.machineRouteRemove).not.toHaveBeenCalled()
  })

  it('tells a refused move or removal under the page, even a route error', async () => {
    const { edit } = editor({
      machineRouteMove: () => refused({ code: 'unknown_route', message: 'no such route' }),
      machineRouteRemove: () => refused({ code: 'route_port', message: 'bad port' }),
    })
    await edit.move(ROUTES[0], 'down')
    expect(edit.formError).toBe('no such route')
    await edit.remove(ROUTES[0])
    expect([edit.formError, edit.urlError]).toEqual(['bad port', null])
  })

  it('holds every change while one runs, until the machines are reloaded', async () => {
    const pending = gate(null)
    const { edit, commands } = editor({ machineRouteMove: () => pending.promise })
    const moving = edit.move(ROUTES[0], 'down')
    expect(edit.busy).toBe(true)
    edit.name = 'Office'
    await edit.rename([])
    await edit.remove(ROUTES[0])
    await edit.move(ROUTES[1], 'up')
    edit.url = URL_TEXT
    await edit.addRoute()
    expect(commands.machineRouteMove).toHaveBeenCalledOnce()
    expect([commands.machineRename, commands.machineRouteRemove, commands.machineMerge].map((call) => call.mock.calls.length)).toEqual([0, 0, 0])
    pending.open()
    await moving
    expect(edit.busy).toBe(false)
  })
})

describe('EditMachine adding a route', () => {
  it('adds the URL pasted, says what changed, then closes the form and reloads the machines', async () => {
    const { edit, commands, onchanged, tell } = editor()
    edit.open()
    edit.url = ` ${URL_TEXT}\n`
    await edit.addRoute()
    expect(commands.machineMerge.mock.calls).toEqual([[3, URL_TEXT]])
    expect(tell.mock.calls).toEqual([[{ level: 'info', message: 'Studio: 1 route added.' }]])
    expect(onchanged).toHaveBeenCalledOnce()
    expect([edit.adding, edit.url]).toEqual([false, ''])
  })

  it.each<[string, MergeView, string]>([
    ['left to the machine that has it', { added: [], token_updated: false, skipped: [URL_TEXT] }, 'Studio: 1 route left to another machine.'],
    ['already there', { added: [], token_updated: false, skipped: [] }, 'Studio: nothing to add.'],
  ])('says so when the address is %s, instead of closing the form in silence', async (_, merged, message) => {
    const { edit, tell } = editor({ machineMerge: () => ok(merged) })
    edit.open()
    await edit.fill(URL_TEXT)
    expect([tell.mock.calls, edit.adding]).toEqual([[[{ level: 'info', message }]], false])
  })

  it('adds the URL scanned', async () => {
    const { edit, commands } = editor()
    edit.open()
    await edit.fill(URL_TEXT)
    expect(commands.machineMerge.mock.calls).toEqual([[3, URL_TEXT]])
    expect(edit.adding).toBe(false)
  })

  it('takes the machine code scanned again whole, for the core to add its addresses and update the token', async () => {
    const code = 'wss://192.168.1.20:9000/?code=7a8b&also=100.64.0.3&name=Studio&fp=q2Ht0dXo3vR1Rr5w8XlJ8ZcT6E4kH7mN0pQwErTyUiO'
    const { edit, commands, onchanged } = editor()
    edit.open()
    await edit.fill(code)
    expect([commands.machineMerge.mock.calls, edit.urlError, edit.adding]).toEqual([[[3, code]], null, false])
    expect(onchanged).toHaveBeenCalledOnce()
  })

  it('refuses a URL without a pairing code under the field, keeping the form open', async () => {
    const { edit, commands } = editor()
    edit.open()
    edit.url = 'wss://100.64.0.3:9000/'
    await edit.addRoute()
    expect([edit.urlError, edit.adding]).toEqual([NO_CODE, true])
    expect(commands.machineMerge).not.toHaveBeenCalled()
  })

  it.each<[string, CommandError, 'urlError' | 'formError']>([
    ['a route error under the field', { code: 'route_empty_code', message: "the code's pairing code is empty" }, 'urlError'],
    ['any other under the page', { code: 'secrets', message: 'the keychain is locked' }, 'formError'],
  ])('puts %s, keeping the form open', async (_, error, field) => {
    const { edit, onchanged } = editor({ machineMerge: () => refused(error) })
    edit.open()
    await edit.fill(URL_TEXT)
    expect(edit[field]).toBe(error.message)
    expect([edit.adding, edit.url, onchanged.mock.calls.length]).toEqual([true, URL_TEXT, 0])
  })

  it('closes the form clearing what was typed, but not while adding', async () => {
    const pending = gate(MERGED)
    const { edit } = editor({ machineMerge: () => pending.promise })
    edit.open()
    const adding = edit.fill(URL_TEXT)
    edit.close()
    expect(edit.adding).toBe(true)
    pending.open()
    await adding
    edit.open()
    edit.url = 'ws://x'
    edit.urlError = NO_CODE
    edit.close()
    expect([edit.adding, edit.url, edit.urlError]).toEqual([false, '', null])
  })
})

describe('EditMachine leaving', () => {
  it('forgets the secret a code was traded for, which a merge that failed leaves behind', async () => {
    const { edit, commands } = editor({ machineMerge: () => refused({ code: 'store', message: 'the Keychain refused' }) })
    edit.open()
    await edit.fill(URL_TEXT)
    expect(commands.machineFormClosed).not.toHaveBeenCalled()
    await edit.leave()
    expect(commands.machineFormClosed).toHaveBeenCalledOnce()
  })
})

describe('EditMachine deleting', () => {
  it('deletes nothing until asked and confirmed', async () => {
    const { edit, commands } = editor()
    await edit.deleteMachine()
    expect(commands.machineRemove).not.toHaveBeenCalled()
    edit.askToDelete()
    expect(edit.deleting).toBe(true)
  })

  it('deletes nothing when cancelled', async () => {
    const { edit, commands } = editor()
    edit.askToDelete()
    edit.formError = 'the disk is full'
    edit.keep()
    await edit.deleteMachine()
    expect([edit.deleting, edit.formError]).toEqual([false, null])
    expect(commands.machineRemove).not.toHaveBeenCalled()
  })

  it('deletes the machine once confirmed, then leaves its screen', async () => {
    const { edit, commands, onchanged, onremoved } = editor()
    edit.askToDelete()
    await edit.deleteMachine()
    expect(commands.machineRemove.mock.calls).toEqual([[3]])
    expect([onremoved.mock.calls.length, onchanged.mock.calls.length, edit.busy]).toEqual([1, 0, false])
  })

  it('tells a refused deletion under the routes, still asking', async () => {
    const { edit, onremoved } = editor({
      machineRemove: () => refused({ code: 'secrets', message: 'the keychain is locked' }),
    })
    edit.askToDelete()
    await edit.deleteMachine()
    expect([edit.formError, edit.deleting, edit.busy]).toEqual(['the keychain is locked', true, false])
    expect(onremoved).not.toHaveBeenCalled()
  })

  it('neither asks nor cancels while a change runs', async () => {
    const pending = gate(null)
    const { edit } = editor({ machineRemove: () => pending.promise })
    edit.askToDelete()
    const deleting = edit.deleteMachine()
    edit.keep()
    expect(edit.deleting).toBe(true)
    pending.open()
    await deleting
    const moved = gate(null)
    const other = editor({ machineRouteMove: () => moved.promise })
    const moving = other.edit.move(ROUTES[0], 'down')
    other.edit.askToDelete()
    expect(other.edit.deleting).toBe(false)
    moved.open()
    await moving
  })
})
