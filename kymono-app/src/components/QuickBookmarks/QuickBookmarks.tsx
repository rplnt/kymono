import { useMemo } from 'react'
import type { Bookmark, BookmarkCategory } from '@/types'
import { useConfigValue } from '@/contexts'
import { TIME_RANGES, CONFIG_PATHS } from '@/config'
import { fetchBookmarksData, minutesSince } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import { NodeLink } from '@/components/NodeLink'

const MAX_DISPLAY = 8
const NO_CATEGORIES: BookmarkCategory[] = []

export function QuickBookmarks({ forceRefresh }: { forceRefresh?: boolean }) {
  const [enabled] = useConfigValue<boolean>(CONFIG_PATHS.QUICK_BOOKMARKS_ENABLED)
  const {
    data: categories,
    loading,
    error,
    reload,
  } = useModuleData({
    fetcher: fetchBookmarksData,
    initial: NO_CATEGORIES,
    enabled,
    forceRefresh,
    errorText: 'data nevydalo',
  })

  // Filter to bookmarks from last month with new replies, sorted by last visited
  // Prioritize those with unread, then fill with descendants-only
  const recentBookmarks = useMemo(() => {
    const maxMinutes = TIME_RANGES[2].minutes // 1M = 30 days
    const withUnread: Bookmark[] = []
    const descendantsOnly: Bookmark[] = []
    const lastVisited: Bookmark[] = []

    for (const cat of categories) {
      for (const bookmark of cat.bookmarks) {
        const minutesAgo = minutesSince(bookmark.visitedAt)

        // Only include if visited in last month
        if (minutesAgo > maxMinutes) continue

        if (bookmark.unread > 0) {
          withUnread.push(bookmark)
        } else if (bookmark.hasDescendants) {
          descendantsOnly.push(bookmark)
        } else {
          lastVisited.push(bookmark)
        }
      }
    }

    // Sort all by last visited (most recent first)
    const sortByVisited = (a: Bookmark, b: Bookmark) => {
      return minutesSince(a.visitedAt) - minutesSince(b.visitedAt)
    }
    withUnread.sort(sortByVisited)
    descendantsOnly.sort(sortByVisited)
    lastVisited.sort(sortByVisited)

    // Prioritize unread, then descendants, fill rest with last visited
    const result = withUnread.slice(0, MAX_DISPLAY)
    if (result.length < MAX_DISPLAY) {
      result.push(...descendantsOnly.slice(0, MAX_DISPLAY - result.length))
    }
    if (result.length < MAX_DISPLAY) {
      result.push(...lastVisited.slice(0, MAX_DISPLAY - result.length))
    }

    return result
  }, [categories])

  // Hide if disabled
  if (!enabled) {
    return null
  }

  return (
    <HomeModule
      title="quick.bookmarks"
      slug="quick-bookmarks"
      loading={loading}
      error={error}
      empty={recentBookmarks.length === 0}
      emptyMessage="No new replies in the last month"
      onReload={reload}
    >
      {recentBookmarks.length > 0 && (
        <div className="quick-bookmarks-list">
          {recentBookmarks.map((bookmark) => (
            <div key={bookmark.id} className="bookmark list-row">
              <NodeLink
                id={bookmark.node}
                className="book-name node-link text-fade-right"
                dangerouslySetInnerHTML={{ __html: bookmark.nameHtml }}
              />
              {(bookmark.unread > 0 || bookmark.hasDescendants) && (
                <span className="book-unread">
                  {bookmark.unread > 0 && (
                    <span className="book-unread-count">{bookmark.unread}</span>
                  )}
                  {bookmark.hasDescendants && (
                    <span className="book-unread-descendants" title="New in thread" />
                  )}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </HomeModule>
  )
}
