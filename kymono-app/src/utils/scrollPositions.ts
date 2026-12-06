const MAX_ENTRIES = 100

// History entry -> how far down the reader was when leaving it
const positions = new Map<string, number>()

/** Forget everything (used by tests). */
export function clearScrollPositions(): void {
  positions.clear()
}

export function getScrollPosition(entry: string): number | undefined {
  return positions.get(entry)
}

export function rememberScrollPosition(entry: string, top: number): void {
  // Re-inserting keeps the most recently used entries when the oldest are dropped
  positions.delete(entry)
  positions.set(entry, top)
  if (positions.size > MAX_ENTRIES) positions.delete(positions.keys().next().value as string)
}
