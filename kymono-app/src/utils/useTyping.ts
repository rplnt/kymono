import { useEffect, useState } from 'react'

/** Fields that bring up a keyboard; a checkbox or a select does not */
const TYPED_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number'])

const isTypingIn = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && TYPED_INPUTS.has(el.type)) ||
  (el instanceof HTMLElement && el.isContentEditable)

/** Less than this taken from the screen is a toolbar coming and going, not a keyboard */
const KEYBOARD_MIN_PX = 120

/**
 * Whether an on-screen keyboard is up: it takes a good part of the screen from what is
 * seen of the page. A field focused by the page brings none up on an iPhone, and a
 * keyboard of the computer's own takes nothing.
 */
const keyboardUp = () => {
  const view = window.visualViewport
  return !!view && window.innerHeight - view.height * view.scale > KEYBOARD_MIN_PX
}

/** Whether the reader is typing in a field with an on-screen keyboard up, while `enabled` */
export function useTyping(enabled: boolean): boolean {
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!enabled) return
    // A page can focus its field before this listens: the keyboard, if it comes, comes later
    let inField = isTypingIn(document.activeElement)
    const update = () => setTyping(inField && keyboardUp())
    const onFocusIn = (e: FocusEvent) => {
      inField = isTypingIn(e.target)
      update()
    }
    const onFocusOut = (e: FocusEvent) => {
      inField = isTypingIn(e.relatedTarget)
      update()
    }
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('focusout', onFocusOut)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('focusout', onFocusOut)
      window.visualViewport?.removeEventListener('resize', update)
      setTyping(false)
    }
  }, [enabled])

  return enabled && typing
}
