import { useMemo } from 'react'
import type { KItem } from '@/types'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { fetchLastKData, stripHtml } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import type { ModuleProps } from '@/components/HomeModule'
import { FeedEntry } from '@/components/FriendsSubmissions/FeedEntry'

const MAX_DISPLAY = 5
const NO_ITEMS: KItem[] = []

const fetchFreshK = async (force: boolean) => (await fetchLastKData('1h', force)).items

export function FreshK({ forceRefresh, standalone = false }: ModuleProps) {
  const [onHome] = useConfigValue<boolean>(CONFIG_PATHS.FRESH_K_ENABLED)
  const enabled = onHome || standalone
  const {
    data: items,
    loading,
    error,
    reload,
  } = useModuleData({
    fetcher: fetchFreshK,
    initial: NO_ITEMS,
    enabled,
    forceRefresh,
    errorText: 'nevydalo',
  })

  const visible = useMemo(
    () =>
      (standalone ? items : items.slice(0, MAX_DISPLAY)).map((item) => ({
        item,
        content: stripHtml(item.content),
      })),
    [items, standalone]
  )

  if (!enabled) return null

  return (
    <HomeModule
      title="fresh.k"
      slug="fresh-k"
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyMessage="No recent karma"
      onReload={reload}
    >
      {visible.map(({ item, content }) => (
        <FeedEntry
          key={item.id}
          id={item.id}
          title={item.name || `node ${item.id}`}
          creatorId={item.creatorId}
          creatorImageUrl={item.creatorImageUrl}
          author={item.owner}
          parentId={item.parentId}
          parentName={item.parentName}
          content={content}
          karma={item.karma}
        />
      ))}
    </HomeModule>
  )
}
