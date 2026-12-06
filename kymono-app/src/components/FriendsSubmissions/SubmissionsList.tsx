import { useState } from 'react'
import type { FriendSubmission } from '@/types'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { fetchFriendsSubmissions, formatRelativeString } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import { FeedEntry } from './FeedEntry'

const ITEMS_PER_PAGE = 5
const MAX_LOADS = 3 // initial + 2 "show more"
const NO_ITEMS: FriendSubmission[] = []

interface SubmissionsListProps {
  title: string
  slug?: string
  emptyMessage: string
  enabledPath: string
  defaultEnabled?: boolean
  filter?: (item: FriendSubmission) => boolean
  forceRefresh?: boolean
}

export function SubmissionsList({
  title,
  slug,
  emptyMessage,
  enabledPath,
  defaultEnabled = true,
  filter,
  forceRefresh,
}: SubmissionsListProps) {
  const [enabled] = useConfigValue(enabledPath, defaultEnabled)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE)
  const {
    data: items,
    loading,
    error,
    reload,
  } = useModuleData({
    fetcher: fetchFriendsSubmissions,
    initial: NO_ITEMS,
    enabled,
    forceRefresh,
    errorText: 'nepodarilo sa',
  })

  if (!enabled) return null

  const filtered = filter ? items.filter(filter) : items
  const maxVisible = MAX_LOADS * ITEMS_PER_PAGE
  const visible = filtered.slice(0, visibleCount)
  const canLoadMore = visibleCount < maxVisible && visibleCount < filtered.length
  const nextBatch = Math.min(ITEMS_PER_PAGE, filtered.length - visibleCount)

  return (
    <HomeModule
      title={title}
      slug={slug}
      loading={loading}
      error={error}
      empty={filtered.length === 0}
      emptyMessage={emptyMessage}
      onReload={() => {
        setVisibleCount(ITEMS_PER_PAGE)
        reload()
      }}
    >
      {visible.map((item) => (
        <FeedEntry
          key={item.id}
          id={item.id}
          title={item.name}
          creatorId={item.creatorId}
          creatorImageUrl={item.creatorImageUrl}
          author={item.login}
          parentId={item.parentId}
          parentName={item.parentName}
          content={item.content}
          karma={item.karma}
          date={fullTimestamps ? item.createdAt : formatRelativeString(item.createdAt)}
        />
      ))}

      {canLoadMore && (
        <button
          className="btn-show-more"
          onClick={() => setVisibleCount((prev) => prev + ITEMS_PER_PAGE)}
        >
          show {nextBatch} more
        </button>
      )}
    </HomeModule>
  )
}
