import type { CommandError } from './bindings'

export type Answered = { status: 'ok' } | { status: 'error'; error: Pick<CommandError, 'code'> }

export const isStale = (answer: Answered) => answer.status === 'error' && answer.error.code === 'stale_boot'

export const watched = async <T extends Answered>(answer: Promise<T>, gone: () => void): Promise<T> => {
  const answered = await answer
  if (isStale(answered)) {
    gone()
  }
  return answered
}
