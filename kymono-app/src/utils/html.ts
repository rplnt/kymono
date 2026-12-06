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

const externalLink = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`

/**
 * Rebuild markup from an allowlist. Everything is re-serialised from the parsed tree:
 * text is escaped, unknown tags are unwrapped, and no attribute is copied through.
 * Inline formatting (bold, italic, safe colours) is always kept; `rich` additionally
 * keeps line breaks and http(s) links, and turns images into links.
 */
function sanitizeNode(node: Node, rich: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.textContent || '')
  if (node.nodeType !== Node.ELEMENT_NODE) return ''

  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  const children = Array.from(el.childNodes)
    .map((child) => sanitizeNode(child, rich))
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

    if (tag === 'a') {
      const href = el.getAttribute('href')
      return isHttpUrl(href) ? externalLink(href, children) : children
    }

    if (tag === 'img') {
      const src = el.getAttribute('src')
      if (!isHttpUrl(src)) return ''
      return externalLink(src, escapeHtml(src.length > 60 ? src.slice(0, 57) + '...' : src))
    }
  }

  return children
}

export function stripHtml(html: string): string {
  return parseFragment(html).textContent?.trim() || ''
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

/** Mail bodies: also line breaks and external links. */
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
