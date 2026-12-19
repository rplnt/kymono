import React, { useCallback, useRef } from 'react'
import type { KItem } from '@/types'
import { useConfigValue } from '@/contexts'
import { fetchKData, fetchLastKData, fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { config, CONFIG_PATHS } from '@/config'
import { KList } from '@/components/KList'
import { StickyBar, StickyBarSections } from '@/components/StickyBar'
import { scrollToTop } from '@/utils/scroll'

type KTab = 'k' | '1h' | '1d' | '1w'

const TABS: { id: KTab; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: '1h', label: '1H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
]

const isNsfw = (item: KItem) =>
  (item.name || '').toLowerCase().includes('nsfw') ||
  (item.parentName || '').toLowerCase().includes('nsfw')

// Only K comes by pages: what got K lately (1H, 1D, 1W) is given whole
const fetchMoreK = (offset: number) => fetchNodeK(config.kNodeId, 'k', offset)

/** The site's K, and what got K lately. */
export function K() {
  useTitle('K')
  // The tab belongs to the history entry, as what the list revealed of it does
  const [activeTab, setActiveTab] = useHistoryState<KTab>('k.tab', 'k')
  const [progressiveDisplay] = useConfigValue<boolean>(CONFIG_PATHS.K_PROGRESSIVE_DISPLAY)
  const [nsfwFilter, setNsfwFilter] = useConfigValue<boolean>(CONFIG_PATHS.K_NSFW_FILTER)
  const fetchTab = useCallback(
    (force: boolean) => (activeTab === 'k' ? fetchKData(force) : fetchLastKData(activeTab, force)),
    [activeTab]
  )

  const tabsEnd = useRef<HTMLDivElement>(null)
  const tabLabel = TABS.find((tab) => tab.id === activeTab)?.label

  const tabBar = (
    <div className="k-tabs">
      {TABS.map((tab, i) => (
        <React.Fragment key={tab.id}>
          {i === 1 && <span className="k-tab-sep">|</span>}
          <button
            className={`k-tab ${activeTab === tab.id ? 'k-tab-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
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

  return (
    <KList
      name="k"
      listKey={activeTab}
      fetchFirst={fetchTab}
      fetchPage={fetchMoreK}
      top={
        <>
          {tabBar}
          <div ref={tabsEnd} />
          <StickyBar headerEnd={tabsEnd} label="K">
            <StickyBarSections
              sections={[
                { label: 'K', onClick: scrollToTop },
                ...(activeTab !== 'k' ? [{ label: tabLabel, onClick: scrollToTop }] : []),
              ]}
            />
          </StickyBar>
        </>
      }
      failure="Failed to load K data"
      errorText=":("
      refresh={{ force: true }}
      progressive={progressiveDisplay}
      hidden={nsfwFilter ? isNsfw : undefined}
    />
  )
}
