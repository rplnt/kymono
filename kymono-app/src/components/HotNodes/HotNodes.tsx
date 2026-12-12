import { useMemo } from 'react'
import type { FriendSubmission } from '@/types'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { fetchFriendsSubmissions, getVisitedSet } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import type { ModuleProps } from '@/components/HomeModule'
import { NodeLink } from '@/components/NodeLink'

const MAX_DISPLAY = 8
// A node is hot once it has this many recent submissions
const MIN_SUBMISSIONS = 3
// Parents that collect submissions without being a place worth listing
const IGNORED_PARENTS = new Set(['123456'])
const NO_SUBMISSIONS: FriendSubmission[] = []

interface HotNode {
  parentId: string
  parentName: string
  count: number
  latestCreatedAt: string
}

export function HotNodes({ forceRefresh, standalone = false }: ModuleProps) {
  const [onHome] = useConfigValue<boolean>(CONFIG_PATHS.HOT_NODES_ENABLED)
  const enabled = onHome || standalone
  const {
    data: submissions,
    loading,
    error,
    reload,
  } = useModuleData({
    fetcher: fetchFriendsSubmissions,
    initial: NO_SUBMISSIONS,
    enabled,
    forceRefresh,
    errorText: 'fial',
  })

  const hotNodes = useMemo(() => {
    const grouped = new Map<string, HotNode>()

    for (const sub of submissions) {
      const existing = grouped.get(sub.parentId)
      if (existing) {
        existing.count++
        if (sub.createdAt > existing.latestCreatedAt) {
          existing.latestCreatedAt = sub.createdAt
        }
      } else {
        grouped.set(sub.parentId, {
          parentId: sub.parentId,
          parentName: sub.parentName,
          count: 1,
          latestCreatedAt: sub.createdAt,
        })
      }
    }

    const hot = Array.from(grouped.values())
      .filter((node) => node.count >= MIN_SUBMISSIONS && !IGNORED_PARENTS.has(node.parentId))
      .sort((a, b) => b.count - a.count || (b.latestCreatedAt > a.latestCreatedAt ? 1 : -1))
    return standalone ? hot : hot.slice(0, MAX_DISPLAY)
  }, [submissions, standalone])

  const visited = getVisitedSet()

  if (!enabled) {
    return null
  }

  return (
    <HomeModule
      title="hot.nodes"
      slug="hot-nodes"
      loading={loading}
      error={error}
      empty={hotNodes.length === 0}
      emptyMessage="No hot nodes right now"
      onReload={reload}
    >
      {hotNodes.length > 0 && (
        <div className="quick-bookmarks-list">
          {hotNodes.map((node) => (
            <div key={node.parentId} className="bookmark list-row">
              <NodeLink
                id={node.parentId}
                className={`book-name node-link text-fade-right${visited.has(node.parentId) ? ' visited' : ''}`}
              >
                {node.parentName}
              </NodeLink>
              <span className="book-unread">
                <span className="book-unread-count">{node.count}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </HomeModule>
  )
}
