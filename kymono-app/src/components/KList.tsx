import { useCallback } from 'react'
import type { ReactNode } from 'react'
import type { KItem, Page } from '@/types'
import { CONFIG_PATHS } from '@/config'
import { useConfigValue } from '@/contexts'
import { useHistoryState } from '@/utils/useHistoryState'
import { useLoad } from '@/utils/useLoad'
import type { ReloadOptions } from '@/utils/useLoad'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import { KItemCard } from '@/components/KItemCard'
import { LoadError } from '@/components/LoadError'
import { LoadNextPage } from '@/components/LoadNextPage'

/** The first page of a K list, with what giving K from the list needs */
interface FirstPage extends Page<KItem> {
  anticsrf?: string
}

/** How many items are revealed, and of which list */
interface Revealed {
  listKey: string
  count: number
}

const INITIAL_VISIBLE = 4
const NONE_REVEALED: Revealed = { listKey: '', count: INITIAL_VISIBLE }

interface KListProps<P extends FirstPage> {
  /** Names what the list keeps with the history entry, apart from that of the other K lists */
  name: string
  /** Which list it is (a tab, a node): what was paged or revealed of another is not of this one */
  listKey: string
  /** The same function between renders for the same list: another one is loaded anew */
  fetchFirst: (force: boolean) => Promise<P>
  /** A page after the first, where the list has more */
  fetchPage: (offset: number) => Promise<Page<KItem>>
  /** Above the list whatever state it is in: the tabs, whose list it is */
  top: ReactNode
  /** What a failure to load is called */
  failure: string
  /** Shown for any failure in place of what the failure itself says */
  errorText?: string
  onLoaded?: (page: P) => void
  /** How a pull to refresh loads the list again */
  refresh: ReloadOptions
  /** Reveals what is loaded a few items at first and then one at a time, not all at once */
  progressive?: boolean
  /** Items that are left out */
  hidden?: (item: KItem) => boolean
}

/**
 * A list of nodes that got K, each with a K button: loaded a page at a time, further pages
 * by a button or, where that is on, as the reader reaches the end. What was paged and
 * revealed belongs to the history entry, so that coming back to the list finds it as long
 * as it was (and the scroll position still fits).
 */
export function KList<P extends FirstPage>({
  name,
  listKey,
  fetchFirst,
  fetchPage,
  top,
  failure,
  errorText,
  onLoaded,
  refresh,
  progressive = false,
  hidden,
}: KListProps<P>) {
  const [showToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [autoLoadOnScroll] = useConfigValue<boolean>(CONFIG_PATHS.K_AUTO_LOAD_SCROLL)
  const [revealed, setRevealed] = useHistoryState(`${name}.visible`, NONE_REVEALED)
  const [later, setLater] = useHistoryState<LaterPages<KItem> | null>(
    `${name}.later`,
    null,
    dropLaterPages
  )
  // Cards are keyed by `generation`, so reloaded data starts from clean cards
  const {
    data: firstPage,
    loading,
    error,
    version: generation,
    reload,
  } = useLoad(fetchFirst, {
    failure,
    onLoaded: (page) => {
      // Another list than the one that was revealed starts from its first few items, and so
      // does that one when it is come back to; with the history entry, the same list comes back
      if (revealed.listKey !== listKey) setRevealed({ listKey, count: INITIAL_VISIBLE })
      onLoaded?.(page)
    },
  })

  const paged = usePagedList({ listKey, first: firstPage, later, setLater, fetchPage })
  const { items, nextOffset } = paged

  usePullToRefresh(() => {
    paged.clear()
    setRevealed({ listKey, count: INITIAL_VISIBLE })
    return reload(refresh)
  })

  const visibleCount = revealed.listKey === listKey ? revealed.count : INITIAL_VISIBLE
  const listed = hidden ? items.filter((item) => !hidden(item)) : items
  const shown = progressive ? listed.slice(0, visibleCount) : listed
  const remaining = listed.length - shown.length

  const showNext = useCallback(
    () =>
      setRevealed((prev) => ({
        listKey,
        count: (prev.listKey === listKey ? prev.count : INITIAL_VISIBLE) + 1,
      })),
    [setRevealed, listKey]
  )

  // What is loaded is revealed first; the next page is asked for when there is none of it left
  const { load: loadPage } = paged
  const loadNext = useCallback(() => {
    showNext()
    loadPage()
  }, [showNext, loadPage])
  const canLoadNext = nextOffset !== null && !paged.loading && !paged.failed

  useProgressiveReveal({
    enabled: !loading && !error && autoLoadOnScroll && (remaining > 0 || canLoadNext),
    revealed: shown.length,
    onReveal: remaining > 0 ? showNext : loadNext,
  })

  if (error) {
    return (
      <LoadError message={errorText ?? error} onRetry={() => reload({ force: true })}>
        {top}
      </LoadError>
    )
  }

  return (
    <div className="k-view">
      {top}
      {loading ? (
        <div className="sp-circle" />
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">&#9733;</div>
          <p className="empty-state-text">No karma items</p>
        </div>
      ) : (
        <>
          {shown.map((item) => (
            <KItemCard
              key={`${generation}-${item.id}`}
              item={item}
              anticsrf={firstPage?.anticsrf}
              fullTimestamps={fullTimestamps}
              showToolbar={showToolbar}
            />
          ))}
          {remaining > 0 && (
            <button className="btn btn-show-more" onClick={showNext}>
              display next ({remaining} remaining)
            </button>
          )}
          {remaining === 0 && (
            <LoadNextPage
              nextOffset={nextOffset}
              loading={paged.loading}
              failed={paged.failed}
              onLoad={loadNext}
            />
          )}
        </>
      )}
    </div>
  )
}
