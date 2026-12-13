export const IMAGE_PASTE = 'imagepaste'

type Heard = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>

export const onImagePaste = (target: Heard, pasted: () => void) => {
  const heard = () => pasted()
  target.addEventListener(IMAGE_PASTE, heard)
  return () => target.removeEventListener(IMAGE_PASTE, heard)
}
