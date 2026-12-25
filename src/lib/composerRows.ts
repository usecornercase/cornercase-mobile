const SLACK_PX = 8
const SHORT_PX = 300
const LONGEST_ROW = 400

export const measured = (text: string) => text.slice(0, LONGEST_ROW)

export const stacks = (text: string, wanted: number, room: number, seen: number | null) => {
  if (seen !== null && seen < SHORT_PX) {
    return false
  }
  return text.includes('\n') || (room > 0 && wanted + SLACK_PX > room)
}
