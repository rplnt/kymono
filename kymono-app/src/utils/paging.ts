import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Page } from '@/types'

/**
 * Where the page after this one starts, or null when there is none. The server does not say
 * how much there is: a page shorter than the listing amount is the last one. One longer than
 * it is no page at all, but everything, from a template that does not page.
 *
 * @param step how far this page got in what the server counts by, if not by its whole length
 */
export function nextPageOffset(
  offset: number,
  count: number,
  listingAmount: number,
  step = count
): number | null {
  return listingAmount > 0 && count === listingAmount ? offset + step : null
}

/** One list after the other, without what the first already has. */
export function joinPages<T extends { id: string }>(first: T[], rest: T[]): T[] {
  const seen = new Set(first.map((item) => item.id))
  const fresh = rest.filter((item) => !seen.has(item.id))
  return fresh.length > 0 ? [...first, ...fresh] : first
}

export interface NextPage {
  loading: boolean
  failed: boolean
  load: () => void
}

/**
 * Asks for the next page of a list: one at a time, and again only when asked to after a
 * failure. `cancel` drops the answer to a page that is still on its way.
 */
export function useNextPage<P>(
  fetchPage: () => Promise<P>,
  onPage: (page: P) => void
): NextPage & { cancel: () => void } {
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const runRef = useRef(0)
  const busyRef = useRef(false)
  // The answer is handled by what is on screen when it comes, not when it was asked for
  const latest = useRef({ fetchPage, onPage })
  useEffect(() => {
    latest.current = { fetchPage, onPage }
  })

  const load = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    const run = runRef.current
    setState('loading')
    let next: 'idle' | 'failed' = 'idle'
    try {
      const page = await latest.current.fetchPage()
      if (run !== runRef.current) return
      latest.current.onPage(page)
    } catch (err) {
      if (run !== runRef.current) return
      console.error('Failed to load the next page:', err)
      next = 'failed'
    }
    busyRef.current = false
    setState(next)
  }, [])

  const cancel = useCallback(() => {
    runRef.current++
    busyRef.current = false
    setState('idle')
  }, [])

  return { loading: state === 'loading', failed: state === 'failed', load, cancel }
}

/** All that was listed when the latest of the later pages was added, the first page included. */
export interface LaterPages<T> extends Page<T> {
  /** The list they are of: a node, a tab, a filter */
  key: string
}

/** For keeping later pages with a history entry: without them, the list is its first page again. */
export const dropLaterPages = () => null

/**
 * A list the server gives a page at a time. The caller loads the first page, as often as it
 * likes: what was added to it stays under it, so that neither a refresh nor coming back to
 * the list (with `later` kept in the history entry) makes it short again.
 */
export function usePagedList<T extends { id: string }>({
  listKey,
  first,
  later,
  setLater,
  fetchPage,
}: {
  listKey: string
  /** Null until it is loaded */
  first: Page<T> | null
  later: LaterPages<T> | null
  setLater: (later: LaterPages<T> | null) => void
  fetchPage: (offset: number, listed: T[]) => Promise<Page<T>>
}): NextPage & { items: T[]; nextOffset: number | null; clear: () => void } {
  const added = first && later?.key === listKey ? later : null
  const items = useMemo(
    () => (first ? joinPages(first.items, added?.items ?? []) : []),
    [first, added]
  )
  const nextOffset = first ? (added ?? first).nextOffset : null

  const { loading, failed, load, cancel } = useNextPage(
    async () => (nextOffset === null ? null : fetchPage(nextOffset, items)),
    (page) => {
      if (!page) return
      const joined = joinPages(items, page.items)
      // A page with nothing new in it comes from a server that does not page
      const ended = joined.length === items.length
      setLater({ key: listKey, items: joined, nextOffset: ended ? null : page.nextOffset })
    }
  )

  // A page of another list is not to be added to this one
  useEffect(() => cancel, [listKey, cancel])

  const clear = useCallback(() => {
    cancel()
    setLater(null)
  }, [cancel, setLater])

  return { items, nextOffset, loading, failed, load, clear }
}
