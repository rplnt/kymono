import { config } from '@/config'

// Safe color patterns - hex, named colors, rgb/rgba, hsl/hsla
const SAFE_COLOR_PATTERNS = [
  /^#[0-9a-f]{3}$/i, // #RGB
  /^#[0-9a-f]{6}$/i, // #RRGGBB
  /^#[0-9a-f]{8}$/i, // #RRGGBBAA
  /^[a-z]{3,20}$/i, // Named colors (red, blue, darkgreen, etc.)
  /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i, // rgb(r,g,b)
  /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*[\d.]+\s*\)$/i, // rgba(r,g,b,a)
  /^hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\)$/i, // hsl(h,s%,l%)
  /^hsla\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*,\s*[\d.]+\s*\)$/i, // hsla(h,s%,l%,a)
]

function sanitizeColor(color: string): string | null {
  const trimmed = color.trim()
  return SAFE_COLOR_PATTERNS.some((pattern) => pattern.test(trimmed)) ? trimmed : null
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const parser = new DOMParser()

function parseFragment(html: string): HTMLElement {
  return parser.parseFromString(`<div>${html}</div>`, 'text/html').body.firstChild as HTMLElement
}

const isHttpUrl = (url: string | null): url is string => !!url && /^https?:\/\//i.test(url)

const KYBERIA_NODE_URL = /^(?:(?:https?:)?\/\/(?:www\.)?kyberia\.sk)?\/id\/(\d+)/i

/**
 * A link as it may be shown, or `label` alone if it leads nowhere safe. A link to a node
 * of the site becomes "/id/<id>", which opens inside the app (see useContentLinks); any
 * other address opens in a new tab: http(s), or a path on the site.
 */
function link(href: string | null, label: string): string {
  const url = (href || '').trim()
  const node = url.match(KYBERIA_NODE_URL)
  if (node) return `<a href="/id/${node[1]}">${label}</a>`

  let external: string | null = null
  if (/^https?:\/\//i.test(url)) external = url
  else if (url.startsWith('//')) external = `https:${url}`
  else if (url.startsWith('/')) external = `${config.externalBase}${url}`
  if (!external) return label
  return `<a href="${escapeHtml(external)}" target="_blank" rel="noopener noreferrer">${label}</a>`
}

const PLAIN_URL = /https?:\/\/[^\s<>"']+/gi

/** Escaped text, with the addresses written out in it turned into links. */
function linkify(text: string): string {
  let html = ''
  let end = 0
  for (const match of text.matchAll(PLAIN_URL)) {
    // Punctuation after an address belongs to the sentence, as does a bracket around it
    let url = match[0].replace(/[.,;:!?]+$/, '')
    if (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1)
    html += escapeHtml(text.slice(end, match.index)) + link(url, escapeHtml(url))
    end = match.index + url.length
  }
  return html + escapeHtml(text.slice(end))
}

/**
 * Rebuild markup from an allowlist. Everything is re-serialised from the parsed tree:
 * text is escaped, unknown tags are unwrapped, and no attribute is copied through.
 * Inline formatting (bold, italic, safe colours) is always kept; `rich` additionally
 * keeps line breaks and links, makes links of addresses written as text, and turns
 * images into links.
 */
function sanitizeNode(node: Node, rich: boolean, inLink = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || ''
    return rich && !inLink ? linkify(text) : escapeHtml(text)
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''

  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  const children = Array.from(el.childNodes)
    .map((child) => sanitizeNode(child, rich, inLink || tag === 'a'))
    .join('')

  if (tag === 'b' || tag === 'strong') return `<b>${children}</b>`
  if (tag === 'i' || tag === 'em') return `<i>${children}</i>`

  if (tag === 'font' || tag === 'span') {
    const rawColor =
      tag === 'font'
        ? el.getAttribute('color')
        : (el.getAttribute('style') || '').match(/color\s*:\s*([^;]+)/i)?.[1]
    const color = rawColor ? sanitizeColor(rawColor) : null
    return color ? `<span style="color:${color}">${children}</span>` : children
  }

  if (rich) {
    if (tag === 'br') return '<br>'

    // A link inside a link is not one: the outer one is kept
    if (tag === 'a') return inLink ? children : link(el.getAttribute('href'), children)

    if (tag === 'img') {
      const src = el.getAttribute('src')
      if (!isHttpUrl(src)) return ''
      const label = escapeHtml(src.length > 60 ? src.slice(0, 57) + '...' : src)
      return inLink ? label : link(src, label)
    }
  }

  return children
}

export function stripHtml(html: string): string {
  return parseFragment(html).textContent?.trim() || ''
}

// Where a tag breaks the text, a space is put, so that words on either side stay apart
const TEXT_BREAKS = /<(?:br|p|div|li|tr|td|th|h[1-6]|blockquote|pre|hr)\b/gi

/**
 * User-authored HTML as plain text, on one line: what it reads as, without scripts, styles
 * or a page title, which some nodes carry as whole pages.
 */
export function htmlToText(html: string): string {
  const root = parseFragment(html.replace(TEXT_BREAKS, ' $&'))
  root.querySelectorAll('script, style, title').forEach((el) => el.remove())
  return (root.textContent || '').replace(/\s+/g, ' ').trim()
}

/** Node and bookmark names: text with bold, italic and colour only. */
export function sanitizeHtml(html: string): string {
  return sanitizeNode(parseFragment(html), false)
}

/** Same as sanitizeHtml, plus the plain-text version from the one parse. */
export function sanitizeHtmlWithText(html: string): { html: string; text: string } {
  const root = parseFragment(html)
  return { html: sanitizeNode(root, false), text: root.textContent?.trim() || '' }
}

/** Mail bodies: also line breaks and links. */
export function sanitizeMailHtml(html: string): string {
  return sanitizeNode(parseFragment(html), true)
}

export function localizeKyberiaLinks(html: string): string {
  return html.replace(/https?:\/\/(?:www\.)?kyberia\.sk\/id\/(\d+)/g, '/id/$1')
}

export function applyNl2br(content: string, nl2br: unknown): string {
  if (nl2br === '1' || nl2br === 1 || nl2br === true) {
    return content.replace(/\n/g, '<br>\n')
  }
  return content
}
