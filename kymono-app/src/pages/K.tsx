import React, { useCallback } from 'react'
import type { KItem } from '@/types'
import { useConfigValue } from '@/contexts'
import { fetchKData, fetchLastKData, fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { useHistoryState } from '@/utils/useHistoryState'
import { useLoad } from '@/utils/useLoad'
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import { config, CONFIG_PATHS } from '@/config'
import { KItemCard } from '@/components/KItemCard'
import { LoadError } from '@/components/LoadError'
import { LoadNextPage } from '@/components/LoadNextPage'

type KTab = 'k' | '1h' | '1d' | '1w'

const TABS: { id: KTab; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: '1h', label: '1H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
]

const INITIAL_VISIBLE = 4

const isNsfw = (item: KItem) =>
  (item.name || '').toLowerCase().includes('nsfw') ||
  (item.parentName || '').toLowerCase().includes('nsfw')

export function K() {
  useTitle('K')
  // Tab and number of revealed items belong to the history entry, so that coming
  // back to the list finds it as long as it was (and the scroll position still fits)
  const [activeTab, setActiveTab] = useHistoryState<KTab>('k.tab', 'k')
  const [showCommentToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [progressiveDisplay] = useConfigValue<boolean>(CONFIG_PATHS.K_PROGRESSIVE_DISPLAY)
  const [autoLoadOnScroll] = useConfigValue<boolean>(CONFIG_PATHS.K_AUTO_LOAD_SCROLL)
  const [nsfwFilter, setNsfwFilter] = useConfigValue<boolean>(CONFIG_PATHS.K_NSFW_FILTER)
  const [visibleCount, setVisibleCount] = useHistoryState('k.visible', INITIAL_VISIBLE)
  const [later, setLater] = useHistoryState<LaterPages<KItem> | null>(
    'k.later',
    null,
    dropLaterPages
  )
  const fetchTab = useCallback(
    (force: boolean) => (activeTab === 'k' ? fetchKData(force) : fetchLastKData(activeTab, force)),
    [activeTab]
  )
  // Cards are keyed by `generation`, so reloaded data starts from clean cards
  const {
    data: firstPage,
    loading,
    error,
    version: generation,
    reload,
  } = useLoad(fetchTab, { failure: 'Failed to load K data' })
  const anticsrf = firstPage?.anticsrf

  // Only K comes by pages: what got K lately (1H, 1D, 1W) is given whole
  const paged = usePagedList({
    listKey: activeTab,
    first: firstPage,
    later,
    setLater,
    fetchPage: (offset) => fetchNodeK(config.kNodeId, 'k', offset),
  })
  const { items, nextOffset } = paged

  usePullToRefresh(() => {
    paged.clear()
    setVisibleCount(INITIAL_VISIBLE)
    return reload({ force: true })
  })

  const filteredItems = nsfwFilter ? items.filter((item) => !isNsfw(item)) : items
  const displayItems = progressiveDisplay ? filteredItems.slice(0, visibleCount) : filteredItems
  const remaining = filteredItems.length - displayItems.length

  const showNext = useCallback(() => setVisibleCount((prev) => prev + 1), [setVisibleCount])

  const selectTab = (tab: KTab) => {
    if (tab === activeTab) return
    setActiveTab(tab)
    setVisibleCount(INITIAL_VISIBLE)
  }

  // What is loaded is revealed first; the next page is asked for when there is none of it left
  const { load: loadPage } = paged
  const loadNext = useCallback(() => {
    showNext()
    loadPage()
  }, [showNext, loadPage])
  const canLoadNext = nextOffset !== null && !paged.loading && !paged.failed

  useProgressiveReveal({
    enabled: !loading && !error && autoLoadOnScroll && (remaining > 0 || canLoadNext),
    revealed: displayItems.length,
    onReveal: remaining > 0 ? showNext : loadNext,
  })

  const tabBar = (
    <div className="k-tabs">
      {TABS.map((tab, i) => (
        <React.Fragment key={tab.id}>
          {i === 1 && <span className="k-tab-sep">|</span>}
          <button
            className={`k-tab ${activeTab === tab.id ? 'k-tab-active' : ''}`}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        </React.Fragment>
      ))}
      <button className="k-tab k-tab-active k-tab-right" onClick={() => setNsfwFilter(!nsfwFilter)}>
        {nsfwFilter ? 'SFW' : 'ALL'}
      </button>
    </div>
  )

  if (loading) {
    return (
      <div>
        {tabBar}
        <div className="sp-circle" />
      </div>
    )
  }

  if (error) {
    return (
      <LoadError message=":(" onRetry={() => reload({ force: true })}>
        {tabBar}
      </LoadError>
    )
  }

  if (items.length === 0) {
    return (
      <div>
        {tabBar}
        <div className="empty-state">
          <div className="empty-state-icon">&#9733;</div>
          <p className="empty-state-text">No karma items</p>
        </div>
      </div>
    )
  }

  return (
    <div className="k-view">
      {tabBar}
      {displayItems.map((item) => (
        <KItemCard
          key={`${generation}-${item.id}`}
          item={item}
          anticsrf={anticsrf}
          fullTimestamps={fullTimestamps}
          showToolbar={showCommentToolbar}
        />
      ))}
      {progressiveDisplay && remaining > 0 && (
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
    </div>
  )
}
