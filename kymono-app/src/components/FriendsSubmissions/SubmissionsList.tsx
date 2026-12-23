import { useState } from 'react'
import type { FriendSubmission } from '@/types'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { fetchFriendsSubmissions, formatRelativeString } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import type { ModuleProps } from '@/components/HomeModule'
import { FeedEntry } from './FeedEntry'
import { SubmissionCard } from './SubmissionCard'
import { timeGapsOf } from './timeGaps'

const NO_ITEMS: FriendSubmission[] = []

interface SubmissionsListProps extends ModuleProps {
  title: string
  slug?: string
  emptyMessage: string
  enabledPath: string
  /** Setting: how many are shown at first, and added by each "show more" */
  countPath: string
  /** Setting: how many can be shown in all */
  maxPath: string
  filter?: (item: FriendSubmission) => boolean
}

export function SubmissionsList({
  title,
  slug,
  emptyMessage,
  enabledPath,
  countPath,
  maxPath,
  filter,
  forceRefresh,
  standalone = false,
}: SubmissionsListProps) {
  const [onHome] = useConfigValue<boolean>(enabledPath)
  const enabled = onHome || standalone
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [perLoad] = useConfigValue<number>(countPath)
  const [max] = useConfigValue<number>(maxPath)
  const [loads, setLoads] = useState(1)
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
  const available = standalone ? filtered : filtered.slice(0, max)
  const visible = standalone ? available : available.slice(0, loads * perLoad)
  const nextBatch = Math.min(perLoad, available.length - visible.length)
  // On its own page, the time between two submissions is shown as space between them
  const gaps = standalone ? timeGapsOf(visible) : null

  return (
    <HomeModule
      title={title}
      slug={slug}
      loading={loading}
      error={error}
      empty={filtered.length === 0}
      emptyMessage={emptyMessage}
      onReload={() => {
        setLoads(1)
        reload()
      }}
    >
      {visible.map((item, i) =>
        standalone ? (
          <SubmissionCard
            key={item.id}
            item={item}
            fullTimestamps={!!fullTimestamps}
            gapBefore={gaps?.[i] ?? 0}
          />
        ) : (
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
        )
      )}

      {nextBatch > 0 && (
        <button className="btn-show-more" onClick={() => setLoads((prev) => prev + 1)}>
          show {nextBatch} more
        </button>
      )}
    </HomeModule>
  )
}
