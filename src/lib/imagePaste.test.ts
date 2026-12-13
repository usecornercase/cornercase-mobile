import { describe, expect, it } from 'vitest'
import { IMAGE_PASTE, onImagePaste } from './imagePaste'

class Window {
  heard = new Map<string, () => void>()

  addEventListener(name: string, listener: () => void) {
    this.heard.set(name, listener)
  }

  removeEventListener(name: string, listener: () => void) {
    if (this.heard.get(name) === listener) this.heard.delete(name)
  }

  tell(name: string) {
    this.heard.get(name)?.()
  }
}

describe('onImagePaste', () => {
  it('calls back each time the app says an image was pasted', () => {
    const window = new Window()
    let pasted = 0
    onImagePaste(window, () => (pasted += 1))
    window.tell(IMAGE_PASTE)
    window.tell(IMAGE_PASTE)
    expect(pasted).toBe(2)
  })

  it('listens to nothing else', () => {
    const window = new Window()
    let pasted = 0
    onImagePaste(window, () => (pasted += 1))
    window.tell('keyboardtop')
    expect([pasted, [...window.heard.keys()]]).toEqual([0, [IMAGE_PASTE]])
  })

  it('stops listening when asked', () => {
    const window = new Window()
    let pasted = 0
    const stop = onImagePaste(window, () => (pasted += 1))
    stop()
    window.tell(IMAGE_PASTE)
    expect([pasted, window.heard.size]).toEqual([0, 0])
  })
})
