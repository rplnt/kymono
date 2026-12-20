import { caretCoordinates } from './caretCoordinates'
import { topInset } from './scroll'

/** Between the line and the list, and between the list and the edge of what is seen */
const GAP_PX = 4

/** How much room there is above and below a line, in what is seen of the page */
export interface Room {
  above: number
  below: number
}

/** Which side of the line a list goes on, and how tall it may be there (null: as tall as it is) */
export interface Placement {
  side: 'below' | 'above'
  maxHeight: number | null
}

/**
 * Under the line when the list fits there, as in any editor; else over it when it fits
 * there; else on the side with more room, made to fit and scrolled.
 */
export function placeList(listHeight: number, room: Room): Placement {
  if (listHeight <= room.below) return { side: 'below', maxHeight: null }
  if (listHeight <= room.above) return { side: 'above', maxHeight: null }
  return room.below >= room.above
    ? { side: 'below', maxHeight: Math.max(0, room.below) }
    : { side: 'above', maxHeight: Math.max(0, room.above) }
}

/** The part of the window that is seen: not under the menu, a sticky bar, or a keyboard */
function seenArea(): { top: number; bottom: number } {
  const view = window.visualViewport
  let top = Math.max(topInset(), view?.offsetTop ?? 0)
  let bottom = Math.min(window.innerHeight, view ? view.offsetTop + view.height : Infinity)
  // The menu at the bottom, when it is shown
  const menu = document.getElementById('main-menu')?.getBoundingClientRect()
  if (menu && menu.height > 0 && menu.top > window.innerHeight / 2)
    bottom = Math.min(bottom, menu.top)
  if (top > bottom) top = bottom
  return { top, bottom }
}

/**
 * Lays a list over a text field at the line being typed: from where `start` is, under that
 * line or over it (see placeList), inside the field's width. The list is positioned in the
 * same box as the field.
 */
export function placeAtCaret(
  list: HTMLElement,
  field: HTMLTextAreaElement,
  start: number,
  caret: number
): void {
  const line = caretCoordinates(field, caret)
  const from = caretCoordinates(field, start)
  // A name wrapped onto the next line starts the list at the start of that line
  const left = from.top === line.top ? from.left : parseFloat(getComputedStyle(field).paddingLeft)
  // A line scrolled out of the field is taken to be at the field's edge
  const lineTop = Math.min(Math.max(line.top, 0), field.offsetHeight - line.height)

  const box = field.getBoundingClientRect()
  const seen = seenArea()
  const room = {
    below: seen.bottom - (box.top + lineTop + line.height) - 2 * GAP_PX,
    above: box.top + lineTop - seen.top - 2 * GAP_PX,
  }

  list.style.maxHeight = ''
  const { side, maxHeight } = placeList(list.offsetHeight, room)
  list.style.maxHeight = maxHeight === null ? '' : `${maxHeight}px`
  if (side === 'below') {
    list.style.top = `${field.offsetTop + lineTop + line.height + GAP_PX}px`
    list.style.bottom = 'auto'
  } else {
    list.style.top = 'auto'
    const parentHeight = (list.offsetParent as HTMLElement | null)?.clientHeight ?? 0
    list.style.bottom = `${parentHeight - (field.offsetTop + lineTop) + GAP_PX}px`
  }
  const widest = Math.max(0, field.offsetWidth - list.offsetWidth)
  list.style.left = `${field.offsetLeft + Math.min(Math.max(left, 0), widest)}px`
  list.dataset.side = side
}
