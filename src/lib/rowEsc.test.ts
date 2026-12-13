import { describe, expect, it, vi } from 'vitest'
import type { PressKey } from './chat.svelte'
import { BOOT, PANE, pressedOk, refused, still } from './chatFakes'
import { pressEsc } from './rowEsc'

const ROW = { pane: PANE, boot: BOOT }

describe('pressEsc', () => {
  it("sends Esc once, to the row's pane and boot", async () => {
    const press = vi.fn(pressedOk)
    await pressEsc(press, still(), ROW)
    expect(press.mock.calls).toEqual([[PANE, BOOT, ['esc']]])
  })

  it("asks for the light tap before the key's answer comes", () => {
    const haptics = still()
    void pressEsc(() => new Promise(() => {}), haptics, ROW)
    expect(vi.mocked(haptics.impactFeedback).mock.calls).toEqual([['light']])
  })

  it('gives no reason once cornercase took the key', async () => {
    expect(await pressEsc(pressedOk, still(), ROW)).toBeNull()
  })

  it.each<[string, PressKey, string]>([
    ["cornercase's reason", () => Promise.resolve(refused('no pane 12')), 'no pane 12'],
    ['a stale boot', () => Promise.resolve(refused('the agent was restarted', 'stale_boot')), 'the agent was restarted'],
    ['a rejected call', () => Promise.reject(new Error('IPC is gone')), 'IPC is gone'],
  ])('gives %s when the key fails', async (_, press, failed) => {
    expect(await pressEsc(press, still(), ROW)).toBe(failed)
  })

  it('still sends the key when the haptics plugin fails', async () => {
    const press = vi.fn(pressedOk)
    const haptics = { impactFeedback: () => Promise.reject(new Error('no plugin')) }
    expect(await pressEsc(press, haptics, ROW)).toBeNull()
    expect(press).toHaveBeenCalledTimes(1)
  })
})
