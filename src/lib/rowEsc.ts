import type { AgentRow_Serialize as AgentRow } from './bindings'
import type { PressKey } from './chat.svelte'
import { tap, type HapticsApi } from './haptics'
import { ESC } from './keys'
import { deliver } from './toasts'

export const pressEsc = (
  press: PressKey,
  haptics: HapticsApi,
  row: Pick<AgentRow, 'pane' | 'boot'>,
): Promise<string | null> => {
  void tap(haptics)
  return deliver(() => press(row.pane, row.boot, [ESC.key]))
}
