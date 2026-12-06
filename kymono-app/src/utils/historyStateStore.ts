const MAX_ENTRIES = 100

// History entry -> name -> value. In memory only: it describes pages of this session.
const store = new Map<string, Map<string, unknown>>()

/** Forget everything (used by tests). */
export function clearHistoryState(): void {
  store.clear()
}

export function readHistoryState<T>(entry: string, name: string, initial: T): T {
  const values = store.get(entry)
  return values?.has(name) ? (values.get(name) as T) : initial
}

export function writeHistoryState(entry: string, name: string, value: unknown): void {
  let values = store.get(entry)
  if (!values) {
    values = new Map()
    store.set(entry, values)
    if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string)
  }
  values.set(name, value)
}
