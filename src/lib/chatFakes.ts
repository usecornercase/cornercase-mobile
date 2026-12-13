import { vi } from 'vitest'
import type { AcceptPastes, AttachImage, AttachPasted, Discard, Images, PasteAttached, Unpaste } from './attach.svelte'
import type {
  AgentRow_Serialize as AgentRow,
  CommandError,
  Message_Serialize as Message,
  Messages_Serialize as Messages,
  QuestionChanged_Serialize as QuestionChanged,
  Style_Serialize as Style,
} from './bindings'
import {
  Chat,
  type Clock,
  type MarkSeen,
  type Page,
  type PressKey,
  type SendText,
} from './chat.svelte'
import type { HapticsApi } from './haptics'
import type { History } from './history'
import type { Asker } from './question.svelte'

export const MACHINE = 1
export const PANE = 12
export const TAB = 6
export const BOOT = 'b1'

export const row = (pane: number, status: string | null): AgentRow => ({
  boot: BOOT,
  project: 4,
  workspace: 5,
  tab: TAB,
  pane,
  project_name: 'mobile',
  workspace_name: 'chat',
  tab_name: 'agent',
  workspace_count: 1,
  agent: 'codex',
  title: null,
  status,
  since: null,
  parent: null,
  depth: 0,
  role: null,
  rank_status: status,
  pull_request: null,
  context: null,
  compacted: false,
  conversation: null,
})

export const said = (id: number, role: Message['role'], text: string, written: string | null = null): Message => ({
  id,
  role,
  text,
  written,
})

export const page = (messages: Message[], more_before = false, conversation: string | null = 'c1'): Messages => ({
  pane: PANE,
  agent: 'claude',
  conversation,
  messages,
  more_before,
})

export const ok = <T>(data: T) => ({ status: 'ok' as const, data })

export const refused = (message: string, code: CommandError['code'] = 'failed') => ({
  status: 'error' as const,
  error: { code, message },
})

export const gate = <T>() => {
  let open: (value: T) => void = () => {}
  const promise = new Promise<T>((resolve) => (open = resolve))
  return { promise, open }
}

type Answers = { [Kind in Parameters<History>[2]['kind']]?: () => ReturnType<History> }

export const fakeHistory = (answers: Answers = {}) =>
  vi.fn<History>((_pane, _boot, asked) => answers[asked.kind]?.() ?? Promise.resolve(ok(page([]))))

export const sentOk: SendText = () => Promise.resolve(ok(null))

export const pressedOk: PressKey = () => Promise.resolve(ok(null))

export const markedOk: MarkSeen = () => Promise.resolve(ok(null))

export const fakeMarker = (answer: () => ReturnType<MarkSeen> = () => markedOk(PANE, BOOT)) => {
  const marked: number[] = []
  const boots: string[] = []
  const markSeen: MarkSeen = (pane, boot) => {
    marked.push(pane)
    boots.push(boot)
    return answer()
  }
  return { markSeen, marked, boots }
}

export const PASTED_PATH = '/Users/me/.local/state/cornercase/pasted/2026-11-09T19-40-12Z/IMG_0042.jpg'

export const THUMBNAIL = 'data:image/jpeg;base64,/9j/2w=='

export const image = (id: number) => ({ id, name: 'IMG_0042.jpg', bytes: 48213, thumbnail: THUMBNAIL })

export const attachedOk: AttachImage = () => Promise.resolve(ok(image(1)))

export const acceptedOk: AcceptPastes = () => Promise.resolve(ok(null))

export const pasteOf = (id: number) => id + 100

export const pastedOk: PasteAttached = (pane, id) =>
  Promise.resolve(ok({ pane, path: PASTED_PATH, bytes: 48213, paste: pasteOf(id) }))

export const unpastedOk: Unpaste = (pane, path) => Promise.resolve(ok({ pane, path, removed: true, why: null }))

export const discardedOk: Discard = () => Promise.resolve()

export const still = (): HapticsApi => ({ impactFeedback: vi.fn(() => Promise.resolve(ok(null))) })

export const fakeClock = () => {
  let now = 0
  const waiting: { at: number; then: () => void; live: boolean }[] = []
  const clock: Clock = {
    after: (ms, then) => {
      const timer = { at: now + ms, then, live: true }
      waiting.push(timer)
      return () => (timer.live = false)
    },
    now: () => now,
  }
  const tick = (ms: number) => {
    now += ms
    waiting.filter((timer) => timer.live && timer.at <= now).forEach((timer) => ((timer.live = false), timer.then()))
  }
  const pending = () => waiting.filter((timer) => timer.live).length
  return { clock, tick, pending }
}

const PLAIN: Style = {
  bold: false,
  dim: false,
  italic: false,
  underline: false,
  overline: false,
  blink: false,
  inverse: false,
  invisible: false,
  strikethrough: false,
  fg: null,
  bg: null,
  underline_style: null,
  underline_colour: null,
}

export const asked = (lines: string[], changes: Partial<QuestionChanged> = {}): QuestionChanged => ({
  machine: MACHINE,
  tab: TAB,
  pane: PANE,
  colours: { fg: null, bg: null, cursor: null, palette: {} },
  rows: lines.map((text) => [{ text, width: text.length, style: PLAIN }]),
  options: lines.flatMap((text) => {
    const numbered = /^(\d)\. (.+)$/.exec(text)
    return numbered === null ? [] : [{ number: Number(numbered[1]), label: numbered[2] }]
  }),
  card: null,
  closed: false,
  ...changes,
})

export const fakeAsker = () => {
  const listeners = new Set<(changed: QuestionChanged) => void>()
  const asker = {
    open: vi.fn<Asker['open']>(() => Promise.resolve(ok(null))),
    close: vi.fn<Asker['close']>(() => Promise.resolve()),
    listen: vi.fn<Asker['listen']>((heard) => {
      listeners.add(heard)
      return Promise.resolve(() => listeners.delete(heard))
    }),
  }
  const tell = (changed: QuestionChanged) => listeners.forEach((heard) => heard(changed))
  return { asker, tell, listening: () => listeners.size }
}

export type Calls = {
  sendText?: SendText
  pressKey?: PressKey
  markSeen?: MarkSeen
  attachImage?: AttachImage
  attachPasted?: AttachPasted
  acceptPastes?: AcceptPastes
  pasteAttached?: PasteAttached
  unpaste?: Unpaste
  discard?: Discard
  haptics?: HapticsApi
  clock?: Clock
  asker?: Asker
  history?: History
}

const imagesOf = ({
  attachImage = attachedOk,
  attachPasted = attachedOk,
  acceptPastes = acceptedOk,
  pasteAttached = pastedOk,
  unpaste = unpastedOk,
  discard = discardedOk,
}: Calls): Images => ({
  attach: attachImage,
  attachPasted,
  acceptPastes,
  paste: pasteAttached,
  unpaste,
  discard,
})

export const fresh = (calls: Calls = {}) => {
  const {
    history = fakeHistory(),
    sendText = sentOk,
    pressKey = pressedOk,
    markSeen = markedOk,
    haptics = still(),
    clock = fakeClock().clock,
    asker = fakeAsker().asker,
  } = calls
  const images = imagesOf(calls)
  return new Chat(MACHINE, PANE, history, sendText, pressKey, markSeen, images, haptics, clock, asker)
}

export const seen = (calls: Calls = {}, status: string | null = 'done') => {
  const chat = fresh(calls)
  chat.see(MACHINE, [row(3, 'working'), row(PANE, status)])
  return chat
}

export const ready = (sendText: SendText = sentOk, status: string | null = 'done', history: History = fakeHistory()) =>
  seen({ sendText, history }, status)

export const settle = () => new Promise((resolve) => setTimeout(resolve))

export const PASTED = ok(image(1))

export const attached = async (sendText: SendText = sentOk, status: string | null = 'done') => {
  const chat = ready(sendText, status)
  await chat.attach()
  return chat
}

export class FakePage implements Page {
  visibilityState: DocumentVisibilityState
  #listeners = new Set<() => void>()

  constructor(visibilityState: DocumentVisibilityState) {
    this.visibilityState = visibilityState
  }

  addEventListener(name: string, listener: () => void) {
    if (name === 'visibilitychange') this.#listeners.add(listener)
  }

  removeEventListener(name: string, listener: () => void) {
    if (name === 'visibilitychange') this.#listeners.delete(listener)
  }

  turn(visibilityState: DocumentVisibilityState) {
    this.visibilityState = visibilityState
    for (const listener of this.#listeners) listener()
  }

  get listening() {
    return this.#listeners.size
  }
}
