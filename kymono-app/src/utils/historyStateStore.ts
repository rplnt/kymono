const MAX_ENTRIES = 100
// How many of them keep their lists as well, which can be megabytes each
const MAX_LISTS = 10

/** Makes a value that holds a loaded list small again; the list is then loaded anew. */
export type Lighten<T> = (value: T) => T

// History entry -> name -> value. In memory only: it describes pages of this session.
const store = new Map<string, Map<string, unknown>>()
// The entries that hold lists, the least recently used first, with how to drop each list
const lists = new Map<string, Map<string, Lighten<unknown>>>()

/** Forget everything (used by tests). */
export function clearHistoryState(): void {
  store.clear()
  lists.clear()
}

export function readHistoryState<T>(entry: string, name: string, initial: T): T {
  const held = lists.get(entry)
  if (held) {
    lists.delete(entry)
    lists.set(entry, held)
  }
  const values = store.get(entry)
  return values?.has(name) ? (values.get(name) as T) : initial
}

/**
 * @param lighten given for a value that can be big: it is kept whole for the pages used last
 *   only, and as `lighten` leaves it for the ones before them
 */
export function writeHistoryState<T>(
  entry: string,
  name: string,
  value: T,
  lighten?: Lighten<T>
): void {
  let values = store.get(entry)
  if (!values) {
    values = new Map()
    store.set(entry, values)
    if (store.size > MAX_ENTRIES) {
      const oldest = store.keys().next().value as string
      store.delete(oldest)
      lists.delete(oldest)
    }
  }
  values.set(name, value)
  if (lighten) holdList(entry, name, value, lighten as Lighten<unknown>)
}

function holdList(entry: string, name: string, value: unknown, lighten: Lighten<unknown>): void {
  const held = lists.get(entry) ?? new Map<string, Lighten<unknown>>()
  // A value with nothing to drop does not take the place of one that has
  if (lighten(value) === value) held.delete(name)
  else held.set(name, lighten)
  lists.delete(entry)
  if (held.size > 0) lists.set(entry, held)

  if (lists.size <= MAX_LISTS) return
  const [oldest, names] = lists.entries().next().value as [string, Map<string, Lighten<unknown>>]
  lists.delete(oldest)
  const values = store.get(oldest)
  names.forEach((drop, listName) => values?.set(listName, drop(values.get(listName))))
}
