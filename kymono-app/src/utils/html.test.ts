import { applyNl2br, localizeKyberiaLinks, sanitizeHtml, sanitizeMailHtml, stripHtml } from './html'

describe('stripHtml', () => {
  it('returns text content only', () => {
    expect(stripHtml(' <b>Bold</b> &amp; <font color="red">red</font> ')).toBe('Bold & red')
  })
})

describe('sanitizeHtml', () => {
  it('keeps bold, italic and safe colours', () => {
    expect(sanitizeHtml('<strong>a</strong><em>b</em><font color="#0c0">c</font>')).toBe(
      '<b>a</b><i>b</i><span style="color:#0c0">c</span>'
    )
    expect(sanitizeHtml('<span style="color: red; font-size: 40px">x</span>')).toBe(
      '<span style="color:red">x</span>'
    )
  })

  it('drops unsafe colour values', () => {
    const out = sanitizeHtml('<span style="color: url(javascript:alert(1))">XSS</span>')
    expect(out).toBe('XSS')
  })

  it('unwraps every other tag and drops its attributes', () => {
    expect(
      sanitizeHtml('<a href="javascript:alert(1)" onclick="x()">link</a><script>x</script>')
    ).toBe('linkx')
  })

  it('escapes text so entity-encoded markup stays text', () => {
    // A node called `&lt;img src=x onerror=alert(1)&gt;` is plain text on kyberia. The result is
    // rendered with dangerouslySetInnerHTML (bookmark names, node titles), so it must stay text.
    const out = sanitizeHtml('&lt;img src=x onerror=alert(1)&gt;')

    const probe = document.createElement('div')
    probe.innerHTML = out
    expect(probe.querySelector('img')).toBeNull()
    expect(probe.textContent).toBe('<img src=x onerror=alert(1)>')
  })
})

describe('sanitizeMailHtml', () => {
  it('escapes text and keeps only http(s) links', () => {
    expect(sanitizeMailHtml('1 &lt; 2 <a href="https://x.sk/?a=1&b=2">x</a>')).toBe(
      '1 &lt; 2 <a href="https://x.sk/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">x</a>'
    )
    expect(sanitizeMailHtml('<a href="javascript:alert(1)">x</a>')).toBe('x')
  })

  it('turns images into links', () => {
    expect(sanitizeMailHtml('<img src="https://x.sk/a.png" onerror="x()">')).toBe(
      '<a href="https://x.sk/a.png" target="_blank" rel="noopener noreferrer">https://x.sk/a.png</a>'
    )
  })
})

describe('localizeKyberiaLinks', () => {
  it('rewrites absolute kyberia node links to app-relative ones', () => {
    expect(localizeKyberiaLinks('<a href="https://kyberia.sk/id/123">x</a>')).toBe(
      '<a href="/id/123">x</a>'
    )
    expect(localizeKyberiaLinks('http://www.kyberia.sk/id/5/')).toBe('/id/5/')
    expect(localizeKyberiaLinks('https://example.com/id/5')).toBe('https://example.com/id/5')
  })
})

describe('applyNl2br', () => {
  it('converts newlines only when the node asks for it', () => {
    expect(applyNl2br('a\nb', '1')).toBe('a<br>\nb')
    expect(applyNl2br('a\nb', 1)).toBe('a<br>\nb')
    expect(applyNl2br('a\nb', '0')).toBe('a\nb')
    expect(applyNl2br('a\nb', undefined)).toBe('a\nb')
  })
})
