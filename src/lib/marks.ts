export type Settling = { id: number; settled: boolean }

export type Marks<M extends Settling> = Record<string, M>

export const unsettled = <M extends Settling>(marks: Marks<M>): Marks<M> =>
  Object.fromEntries(Object.entries(marks).filter(([, mark]) => !mark.settled))

export const settled = <M extends Settling>(marks: Marks<M>, key: string, id: number, failed: boolean): Marks<M> => {
  const mark = marks[key]
  if (mark?.id !== id) {
    return marks
  }
  if (!failed) {
    return { ...marks, [key]: { ...mark, settled: true } }
  }
  return Object.fromEntries(Object.entries(marks).filter(([kept]) => kept !== key))
}
