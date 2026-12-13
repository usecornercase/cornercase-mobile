import type { Message_Serialize as Message } from './bindings'
import { said } from './history'

export type Unseen = { first: number; count: number }

export const unseenAfter = (unseen: Unseen | null, came: Message[], absent: boolean): Unseen | null => {
  const written = came.filter((message) => !said(message))
  if (written.length === 0) {
    return unseen
  }
  if (unseen !== null) {
    return { first: unseen.first, count: unseen.count + written.length }
  }
  return absent ? { first: written[0].id, count: written.length } : null
}

export const newName = (count: number) => `${count} new ${count === 1 ? 'message' : 'messages'}, go to the first`
