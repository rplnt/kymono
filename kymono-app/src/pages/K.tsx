import React, { useState, useEffect, useCallback, useRef, memo } from 'react'
import type { KItem } from '@/types'
import { useConfigValue } from '@/contexts'
import { fetchKData, fetchLastKData, scrollToElement } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { useContentLinks } from '@/utils/useContentLinks'
import { useHistoryState } from '@/utils/useHistoryState'
import { useGiveK } from '@/utils/useGiveK'
import { CONFIG_PATHS } from '@/config'
import { UserAvatar } from '@/components/Avatar'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

type KTab = 'k' | '1h' | '1d' | '1w'

const TABS: { id: KTab; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: '1h', label: '1H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
]

const INITIAL_VISIBLE = 4

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

const scrollToItem = (itemId: string, direction: 'prev' | 'self' | 'next') => {
  const el = document.getElementById(`k-item-${itemId}`)
  const target =
    direction === 'prev'
      ? el?.previousElementSibling
      : direction === 'next'
        ? el?.nextElementSibling
        : el
  if (target) scrollToElement(target)
}

interface KItemCardProps {
  item: KItem
  anticsrf: string | undefined
  fullTimestamps: boolean
  showToolbar: boolean
}

const KItemCard = memo(function KItemCard({
  item,
  anticsrf,
  fullTimestamps,
  showToolbar,
}: KItemCardProps) {
  const [collapsed, setCollapsed] = useState(false)
  const k = useGiveK(item.id, anticsrf)
  const onContentClick = useContentLinks()
  const karma = item.karma + k.given

  const kBtn = (
    <span className="toolbar-k-right">
      <GiveKButton given={item.givenK} state={k.state} onGive={k.give} />
    </span>
  )

  return (
    <div id={`k-item-${item.id}`} className={`comment${collapsed ? ' collapsed' : ''}`}>
      <div className="comment-header collapsible" onClick={() => setCollapsed((prev) => !prev)}>
        <UserAvatar userId={item.creatorId} imageUrl={item.creatorImageUrl} />
        <div className="comment-meta">
          <div className="comment-meta-line">
            <NodeLink id={item.creatorId} className="comment-author" onClick={stopPropagation}>
              {item.owner}
            </NodeLink>
            <Timestamp
              createdAt={item.createdAt}
              updatedAt={item.updatedAt}
              fullTimestamps={fullTimestamps}
            />
            {karma > 0 && <span className="comment-karma karma-value">{karma}K</span>}
          </div>
          <div className="comment-meta-line">
            <NodeLink id={item.id} className="comment-title" onClick={stopPropagation}>
              {item.name || `node ${item.id}`}
            </NodeLink>
            <span className="k-parent-ref">
              <span className="k-parent-in">in</span>
              <NodeLink id={item.parentId} className="k-parent-link" onClick={stopPropagation}>
                {item.parentName}
              </NodeLink>
            </span>
          </div>
        </div>
      </div>
      {!collapsed && (
        <div className="comment-body">
          <div
            className="comment-content"
            dangerouslySetInnerHTML={{ __html: item.content }}
            onClick={onContentClick}
          />
        </div>
      )}
      {showToolbar ? (
        <div className="comment-toolbar">
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'prev')}>
            prev
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'self')}>
            up
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'next')}>
            next
          </button>
          {kBtn}
        </div>
      ) : (
        <div className="comment-toolbar">{kBtn}</div>
      )}
    </div>
  )
})

const isNsfw = (item: KItem) =>
  (item.name || '').toLowerCase().includes('nsfw') ||
  (item.parentName || '').toLowerCase().includes('nsfw')

export function K() {
  useTitle('K')
  const [items, setItems] = useState<KItem[]>([])
  const [anticsrf, setAnticsrf] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Tab and number of revealed items belong to the history entry, so that coming
  // back to the list finds it as long as it was (and the scroll position still fits)
  const [activeTab, setActiveTab] = useHistoryState<KTab>('k.tab', 'k')
  // Bumped per load: cards are keyed by it, so reloaded data starts from clean cards
  const [generation, setGeneration] = useState(0)
  const [showCommentToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [progressiveDisplay] = useConfigValue<boolean>(CONFIG_PATHS.K_PROGRESSIVE_DISPLAY)
  const [autoLoadOnScroll] = useConfigValue<boolean>(CONFIG_PATHS.K_AUTO_LOAD_SCROLL)
  const [nsfwFilter, setNsfwFilter] = useConfigValue<boolean>(CONFIG_PATHS.K_NSFW_FILTER)
  const [visibleCount, setVisibleCount] = useHistoryState('k.visible', INITIAL_VISIBLE)
  // Identifies the latest load, so a slow response for another tab is ignored
  const loadIdRef = useRef(0)

  const loadData = useCallback(async (tab: KTab, force = false) => {
    const loadId = ++loadIdRef.current
    setLoading(true)
    setError(null)
    try {
      const data = tab === 'k' ? await fetchKData(force) : await fetchLastKData(tab, force)
      if (loadId !== loadIdRef.current) return
      setItems(data.items)
      setAnticsrf(data.anticsrf)
      setGeneration((g) => g + 1)
    } catch (err) {
      if (loadId !== loadIdRef.current) return
      console.error('Failed to load K data:', err)
      setError(':(')
    } finally {
      if (loadId === loadIdRef.current) setLoading(false)
    }
  }, [])

  usePullToRefresh(() => {
    setVisibleCount(INITIAL_VISIBLE)
    return loadData(activeTab, true)
  })

  useEffect(() => {
    loadData(activeTab)
  }, [loadData, activeTab])

  const filteredItems = nsfwFilter ? items.filter((item) => !isNsfw(item)) : items
  const displayItems = progressiveDisplay ? filteredItems.slice(0, visibleCount) : filteredItems
  const remaining = filteredItems.length - displayItems.length

  const showNext = useCallback(() => setVisibleCount((prev) => prev + 1), [setVisibleCount])

  const selectTab = (tab: KTab) => {
    if (tab === activeTab) return
    setActiveTab(tab)
    setVisibleCount(INITIAL_VISIBLE)
  }

  useProgressiveReveal({
    enabled: !loading && !error && progressiveDisplay && autoLoadOnScroll && remaining > 0,
    revealed: visibleCount,
    onReveal: showNext,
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
      <div className="error-container">
        {tabBar}
        <p className="error-message">{error}</p>
        <button className="btn btn-retry" onClick={() => loadData(activeTab, true)}>
          Retry
        </button>
      </div>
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
    </div>
  )
}
