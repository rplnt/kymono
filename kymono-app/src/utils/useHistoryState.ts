import { useCallback, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { readHistoryState, writeHistoryState } from './historyStateStore'

/**
 * Like useState, but the value belongs to the current history entry: going back or
 * forward to a page finds it as it was left (which tab, how much was revealed, what
 * was collapsed), while a fresh visit to the same address starts from `initial`.
 */
export function useHistoryState<T>(
  name: string,
  initial: T
): [T, (next: T | ((prev: T) => T)) => void] {
  const { key, pathname } = useLocation()
  // The first entry of a session has no key of its own, so the path is part of the identity
  const entry = `${key}:${pathname}`
  const [initialValue] = useState(initial)
  const [slot, setSlot] = useState(() => ({
    entry,
    value: readHistoryState(entry, name, initialValue),
  }))

  let current = slot
  if (slot.entry !== entry) {
    // The component stayed mounted while the entry changed (e.g. from one node to another)
    current = { entry, value: readHistoryState(entry, name, initialValue) }
    setSlot(current)
  }

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = readHistoryState(entry, name, initialValue)
      const value = typeof next === 'function' ? (next as (prev: T) => T)(prev) : next
      writeHistoryState(entry, name, value)
      setSlot({ entry, value })
    },
    [entry, name, initialValue]
  )

  return [current.value, set]
}
