import { joinPages, nextPageOffset } from './paging'

describe('where the next page starts', () => {
  it('is after a full page, and nowhere after a short one', () => {
    expect(nextPageOffset(0, 32, 32)).toBe(32)
    expect(nextPageOffset(32, 32, 32)).toBe(64)
    expect(nextPageOffset(64, 31, 32)).toBeNull()
    expect(nextPageOffset(0, 0, 32)).toBeNull()
  })

  it('is nowhere when the server gave everything, or does not tell its page size', () => {
    expect(nextPageOffset(0, 128, 32)).toBeNull()
    expect(nextPageOffset(0, 128, 0)).toBeNull()
  })
})

describe('joining pages', () => {
  it('keeps the first of what is in both', () => {
    const first = [{ id: '1', from: 'first' }]
    expect(
      joinPages(first, [
        { id: '1', from: 'rest' },
        { id: '2', from: 'rest' },
      ])
    ).toEqual([
      { id: '1', from: 'first' },
      { id: '2', from: 'rest' },
    ])
    expect(joinPages(first, [])).toBe(first)
  })
})
