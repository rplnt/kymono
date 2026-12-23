/** What decides where text falls in a field, copied to the hidden copy that measures it */
const TEXT_STYLE = [
  'boxSizing',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontFamily',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textIndent',
  'textTransform',
  'tabSize',
  'whiteSpace',
  'wordBreak',
  'overflowWrap',
  'direction',
] as const

/** Where a line of a field's text is drawn, in the field's own box, its scrolling counted */
export interface CaretCoordinates {
  top: number
  left: number
  /** The height of a line */
  height: number
}

/**
 * Where the character at `position` of a text field is drawn. A browser does not say, so the
 * text up to it is laid out in a hidden copy of the field, the same width and type, and the
 * spot after it measured.
 */
export function caretCoordinates(el: HTMLTextAreaElement, position: number): CaretCoordinates {
  const style = getComputedStyle(el)
  const copy = document.createElement('div')
  for (const name of TEXT_STYLE) copy.style[name] = style[name]
  Object.assign(copy.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    width: `${el.offsetWidth}px`,
    // With a scrollbar, the text is as much narrower as in the field
    overflowY: el.scrollHeight > el.clientHeight ? 'scroll' : 'hidden',
  })
  copy.textContent = el.value.slice(0, position)
  // Takes no room and never moves to a line of its own: it is where the caret is
  const mark = document.createElement('span')
  mark.textContent = '\u200b'
  copy.appendChild(mark)
  document.body.appendChild(copy)

  const lineHeight = parseFloat(style.lineHeight) || mark.offsetHeight
  // The mark is as tall as its letters; the line is taller by the same space above and below
  const top = mark.offsetTop - (lineHeight - mark.offsetHeight) / 2
  const coordinates = {
    top: top + parseFloat(style.borderTopWidth) - el.scrollTop,
    left: mark.offsetLeft + parseFloat(style.borderLeftWidth) - el.scrollLeft,
    height: lineHeight,
  }
  copy.remove()
  return coordinates
}
