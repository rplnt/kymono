export interface TextPart {
  text: string
  match: boolean
}

/** A text as it is compared: lower case, accents dropped. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Where terms are found in a text, as [start, end) ranges in order, with overlaps joined. */
function findMatches(text: string, terms: readonly string[]): [number, number][] {
  const needles = terms.map(foldText).filter(Boolean)
  if (needles.length === 0) return []

  // Folding can change the length of a text (an accent written apart disappears), so
  // each folded character remembers which stretch of the text it came from.
  let folded = ''
  const from: number[] = []
  const to: number[] = []
  let at = 0
  for (const char of text) {
    // Plain letters, most of any text, fold to their lower case without the cost of the rest
    const foldedChar = char < '\u0080' ? char.toLowerCase() : foldText(char)
    for (let i = 0; i < foldedChar.length; i++) {
      from.push(at)
      to.push(at + char.length)
    }
    folded += foldedChar
    at += char.length
  }

  const found: [number, number][] = []
  for (const needle of needles) {
    for (let i = folded.indexOf(needle); i !== -1; i = folded.indexOf(needle, i + 1)) {
      found.push([from[i], to[i + needle.length - 1]])
    }
  }
  found.sort((a, b) => a[0] - b[0])

  const joined: [number, number][] = []
  for (const range of found) {
    const last = joined[joined.length - 1]
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1])
    else joined.push([...range])
  }
  return joined
}

/**
 * A text cut into the parts that match one of the terms and the parts between. Case and
 * accents make no difference.
 */
export function splitMatches(text: string, terms: readonly string[]): TextPart[] {
  const parts: TextPart[] = []
  let done = 0
  for (const [start, end] of findMatches(text, terms)) {
    if (start > done) parts.push({ text: text.slice(done, start), match: false })
    parts.push({ text: text.slice(start, end), match: true })
    done = end
  }
  if (done < text.length || parts.length === 0) {
    parts.push({ text: text.slice(done), match: false })
  }
  return parts
}

/** Wraps the terms in <mark> wherever the text of some markup has them; tags and attributes stay as they are. */
export function markInHtml(html: string, terms: readonly string[]): string {
  if (!terms.some(Boolean)) return html
  const template = document.createElement('template')
  template.innerHTML = html

  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  while (walker.nextNode()) texts.push(walker.currentNode as Text)

  for (const node of texts) {
    const parts = splitMatches(node.data, terms)
    if (!parts.some((part) => part.match)) continue
    node.replaceWith(
      ...parts.map((part) => {
        if (!part.match) return part.text
        const mark = document.createElement('mark')
        mark.textContent = part.text
        return mark
      })
    )
  }
  return template.innerHTML
}
