import {
  formatDate,
  formatRelativeDate,
  minutesSince,
  parseServerDate,
  parseVisitDate,
} from './date'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
const ago = (ms: number) => new Date(Date.now() - ms)

describe('parseVisitDate', () => {
  it('parses valid date string', () => {
    const result = parseVisitDate('2024-03-15 14:30:45')

    expect(result).toBeInstanceOf(Date)
    expect(result?.getFullYear()).toBe(2024)
    expect(result?.getMonth()).toBe(2) // March (0-indexed)
    expect(result?.getDate()).toBe(15)
    expect(result?.getHours()).toBe(14)
    expect(result?.getMinutes()).toBe(30)
    expect(result?.getSeconds()).toBe(45)
  })

  it('returns null for empty string', () => {
    expect(parseVisitDate('')).toBeNull()
  })

  it('returns null for invalid format', () => {
    expect(parseVisitDate('not a date')).toBeNull()
    expect(parseVisitDate('2024/03/15')).toBeNull()
    expect(parseVisitDate('15-03-2024 14:30:45')).toBeNull()
  })
})

describe('parseServerDate', () => {
  it('reads the server format as local time without relying on Date string parsing', () => {
    const date = parseServerDate('2026-03-08 09:05:07')
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 8])
    expect([date.getHours(), date.getMinutes(), date.getSeconds()]).toEqual([9, 5, 7])
  })

  it('still accepts ISO strings', () => {
    expect(parseServerDate('2026-03-08T09:05:07.000Z').toISOString()).toBe(
      '2026-03-08T09:05:07.000Z'
    )
  })

  it('returns an invalid date for garbage rather than throwing', () => {
    expect(Number.isNaN(parseServerDate('nope').getTime())).toBe(true)
  })
})

describe('minutesSince', () => {
  it('calculates minutes since a date', () => {
    const diff = minutesSince(ago(30 * MINUTE))

    expect(diff).toBeGreaterThanOrEqual(29)
    expect(diff).toBeLessThanOrEqual(31)
  })

  it('treats a missing date as infinitely long ago', () => {
    expect(minutesSince(null)).toBe(Infinity)
  })
})

describe('formatDate', () => {
  it('formats as DD.MM.YYYY HH:MM', () => {
    expect(formatDate(new Date(2026, 2, 5, 7, 9))).toBe('05.03.2026 07:09')
  })
})

describe('formatRelativeDate', () => {
  it.each([
    [20 * 1000, 'now'],
    [5 * MINUTE, '5m'],
    [3 * 60 * MINUTE, '3h'],
    [2 * DAY, '2d'],
    [14 * DAY, '2w'],
    [90 * DAY, '3mo'],
    [800 * DAY, '2y'],
  ])('%d ms ago -> %s', (ms, expected) => {
    expect(formatRelativeDate(ago(ms))).toBe(expected)
  })

  it('reports the last days of the first year in months, not as zero years', () => {
    // 360-364 days is 12 "months" of 30 days but 0 years of 365 days
    expect(formatRelativeDate(ago(362 * DAY))).toBe('11mo')
    expect(formatRelativeDate(ago(366 * DAY))).toBe('1y')
  })
})
