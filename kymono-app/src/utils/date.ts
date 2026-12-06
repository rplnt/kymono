/**
 * Parse a date string in format "YYYY-MM-DD HH:MM:SS"
 */
export function parseVisitDate(dateStr: string): Date | null {
  if (!dateStr) return null

  const match = dateStr.match(/(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2}):(\d{2})/)
  if (!match) return null

  const [, year, month, day, hour, minute, second] = match
  return new Date(
    parseInt(year),
    parseInt(month) - 1, // months are 0-indexed
    parseInt(day),
    parseInt(hour),
    parseInt(minute),
    parseInt(second)
  )
}

/**
 * Parse a server timestamp ("YYYY-MM-DD HH:MM:SS", read as local time).
 * `new Date(string)` is only specified for ISO strings, so the server format is
 * parsed by hand; anything else falls back to the Date constructor.
 * Never throws: unparseable input yields an Invalid Date.
 */
export function parseServerDate(dateStr: string): Date {
  return parseVisitDate(dateStr) ?? new Date(dateStr)
}

/**
 * Calculate minutes since a Date object
 */
export function minutesSince(date: Date | null): number {
  if (!date) return Infinity
  return Math.floor((Date.now() - date.getTime()) / (60 * 1000))
}

/**
 * Format a Date as a localized string
 */
export function formatDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`
}

/**
 * Format a Date as a relative time string (e.g., "2h", "3d")
 */
export function formatRelativeDate(date: Date): string {
  const diff = Date.now() - date.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)
  const weeks = Math.floor(days / 7)
  const months = Math.floor(days / 30)
  const years = Math.floor(days / 365)

  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  if (hours < 24) return `${hours}h`
  if (days < 7) return `${days}d`
  if (weeks < 5) return `${weeks}w`
  // 360-364 days is already 12 thirty-day "months" but not yet a year
  if (years < 1) return `${Math.min(months, 11)}mo`
  return `${years}y`
}

/**
 * Format a date string as relative time
 */
export function formatRelativeString(dateStr: string): string {
  return formatRelativeDate(parseServerDate(dateStr))
}
