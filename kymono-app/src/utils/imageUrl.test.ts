import { copyText, placeAt, urlPreview } from './imageUrl'

describe('urlPreview', () => {
  it('shows the host and the file, without the scheme', () => {
    expect(urlPreview('https://i.imgur.com/abc.jpg')).toBe('i.imgur.com/abc.jpg')
  })

  it('elides the middle of a longer path', () => {
    expect(urlPreview('https://cdn.example.org/2026/12/07/photo.png')).toBe(
      'cdn.example.org/…/photo.png'
    )
  })

  it('drops "www.", the query and the fragment', () => {
    expect(urlPreview('https://www.example.com/a/pic.gif?size=big&x=1#top')).toBe(
      'example.com/…/pic.gif'
    )
  })

  it('shows only the host for an address without a path', () => {
    expect(urlPreview('https://example.com/')).toBe('example.com')
    expect(urlPreview('https://example.com')).toBe('example.com')
  })

  it('ignores a trailing slash', () => {
    expect(urlPreview('https://example.com/album/123/')).toBe('example.com/…/123')
  })

  it('keeps the end of a file name that is too long', () => {
    const preview = urlPreview(
      'https://img.example.com/uploads/a-very-long-file-name-that-goes-on-and-on-1234567890.jpeg',
      40
    )

    expect(preview).toHaveLength(40)
    expect(preview.startsWith('img.example.com/…/…')).toBe(true)
    expect(preview.endsWith('1234567890.jpeg')).toBe(true)
  })

  it('keeps the port of the host', () => {
    expect(urlPreview('http://localhost:8099/img/a.png')).toBe('localhost:8099/…/a.png')
  })

  it('cuts an address without a host to the allowed length', () => {
    const preview = urlPreview('data:image/png;base64,' + 'A'.repeat(200), 30)

    expect(preview).toHaveLength(30)
    expect(preview.startsWith('data:image/png;base64,')).toBe(true)
    expect(preview.endsWith('…')).toBe(true)
  })

  it('returns something that is not an address as it is', () => {
    expect(urlPreview('not a url')).toBe('not a url')
    expect(urlPreview('')).toBe('')
  })

  it('never gets longer than allowed, even with a very long host', () => {
    const preview = urlPreview('https://' + 'sub.'.repeat(20) + 'example.com/a/b.jpg', 40)

    expect(preview.length).toBeLessThanOrEqual(40)
  })
})

describe('placeAt', () => {
  const viewport = { width: 400, height: 800 }
  const size = { width: 200, height: 300 }

  it('opens a box to the right of and below the point when it fits there', () => {
    expect(placeAt({ x: 50, y: 60 }, size, viewport)).toEqual({ x: 50, y: 60 })
  })

  it('opens to the left and above when there is no room right and below', () => {
    // Not slid over the point: what is under the finger must not become a button
    expect(placeAt({ x: 390, y: 790 }, size, viewport)).toEqual({ x: 190, y: 490 })
  })

  it('flips one direction only when the other has room', () => {
    expect(placeAt({ x: 100, y: 700 }, size, viewport)).toEqual({ x: 100, y: 400 })
    expect(placeAt({ x: 300, y: 100 }, size, viewport)).toEqual({ x: 100, y: 100 })
  })

  it('keeps the box on screen when it fits on neither side of the point', () => {
    expect(placeAt({ x: 150, y: 400 }, { width: 300, height: 500 }, viewport)).toEqual({
      x: 92,
      y: 292,
    })
  })

  it('keeps a margin to the left and top edges', () => {
    expect(placeAt({ x: 0, y: -20 }, size, viewport)).toEqual({ x: 8, y: 8 })
  })

  it('keeps the top left corner on screen when the box is larger than the screen', () => {
    expect(placeAt({ x: 100, y: 100 }, { width: 500, height: 900 }, viewport)).toEqual({
      x: 8,
      y: 8,
    })
  })
})

describe('copyText', () => {
  const setClipboard = (clipboard: unknown) =>
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })

  afterEach(() => setClipboard(undefined))

  it('writes the text to the clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })

    await expect(copyText('https://example.com/a.jpg')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('https://example.com/a.jpg')
  })

  it('reports failure when the browser refuses', async () => {
    setClipboard({ writeText: jest.fn().mockRejectedValue(new Error('denied')) })

    await expect(copyText('x')).resolves.toBe(false)
  })

  it('reports failure when there is no clipboard', async () => {
    setClipboard(undefined)

    await expect(copyText('x')).resolves.toBe(false)
  })
})
