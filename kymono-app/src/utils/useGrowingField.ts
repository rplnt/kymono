import { useEffect, useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/** How long an empty field stays open after it is left: a tap on a button under it lands first */
const COLLAPSE_DELAY_MS = 300

/**
 * Gives the field's CSS the height of its text, wrapped rows included. Measured on a hidden
 * copy of it: shrinking the field itself to measure, even unseen, can move the page.
 */
function measureText(el: HTMLTextAreaElement) {
  // A height of its own is the one the reader dragged it to
  if (el.style.height || !el.parentNode) return
  const copy = el.cloneNode() as HTMLTextAreaElement
  copy.removeAttribute('id')
  copy.removeAttribute('name')
  copy.setAttribute('aria-hidden', 'true')
  copy.tabIndex = -1
  Object.assign(copy.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    width: `${el.offsetWidth}px`,
    height: '0',
    minHeight: '0',
    overflow: 'hidden',
  })
  copy.value = el.value
  el.parentNode.appendChild(copy)
  const border = copy.offsetHeight - copy.clientHeight
  const height = copy.scrollHeight + border
  copy.remove()
  el.style.setProperty('--text-height', `${height}px`)
}

/**
 * A text field that takes little room until it is used. Two rows while empty and not focused
 * (`collapsed`); open, it is as tall as its text, wrapped rows included, between the limits
 * its CSS sets (`.grows-on-focus`). This measures the text and gives its height to the CSS
 * as `--text-height`.
 *
 * A size the reader drags it to stays: the field is then left as it is.
 */
export function useGrowingField(
  field: RefObject<HTMLTextAreaElement | null>,
  value: string
): { collapsed: boolean } {
  const [focused, setFocused] = useState(false)
  // Shut for good: the moment after it was left empty has passed
  const [shut, setShut] = useState(value === '')
  const open = focused || value !== ''

  useEffect(() => {
    const el = field.current
    if (!el) return
    const onFocus = () => {
      setFocused(true)
      setShut(false)
    }
    const onBlur = () => setFocused(false)
    el.addEventListener('focus', onFocus)
    el.addEventListener('blur', onBlur)
    return () => {
      el.removeEventListener('focus', onFocus)
      el.removeEventListener('blur', onBlur)
    }
  }, [field])

  useEffect(() => {
    if (open || shut) return
    const timer = setTimeout(() => setShut(true), COLLAPSE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [open, shut])

  // Measured again when the text changes, and when the width changes how it wraps
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    const measure = () => measureText(el)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [field, value])

  return { collapsed: !open && shut }
}
