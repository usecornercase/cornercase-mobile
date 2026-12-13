import { listening, type Listened } from './backSwipe'

type Pressing = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing'>

const held = (event: Pressing) => event.ctrlKey && event.metaKey && !event.altKey && !event.shiftKey

export const togglesMenu = (event: Pressing) =>
  held(event) && !event.isComposing && (event.code === 'KeyS' || event.key.toLowerCase() === 's')

export const watchMenuKey = (page: Listened, toggle: () => void) =>
  listening(page, [
    [
      'keydown',
      (event) => {
        if (togglesMenu(event as KeyboardEvent)) {
          event.preventDefault()
          toggle()
        }
      },
      { capture: true },
    ],
  ])
