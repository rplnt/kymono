import { CONFIG_PATHS } from '@/config'
import { QuickBookmarks } from '@/components/QuickBookmarks'
import { MpnModule } from '@/components/MpnModule'
import { FriendsSubmissions } from '@/components/FriendsSubmissions'
import { LatestSubmissions } from '@/components/LatestSubmissions'
import { HotNodes } from '@/components/HotNodes'
import { FreshK } from '@/components/FreshK'

export type ModuleId =
  | 'quickBookmarks'
  | 'mpn'
  | 'friendsSubmissions'
  | 'latestSubmissions'
  | 'hotNodes'
  | 'freshK'

export interface ModuleConfig {
  id: ModuleId
  component: React.ComponentType<{ forceRefresh?: boolean }>
  orderPath: string
  /** Path segment of the module's own page: /module/<route> */
  route: string
}

export const MODULES: ModuleConfig[] = [
  { id: 'mpn', component: MpnModule, orderPath: CONFIG_PATHS.MPN_ORDER, route: 'mpn' },
  {
    id: 'quickBookmarks',
    component: QuickBookmarks,
    orderPath: CONFIG_PATHS.QUICK_BOOKMARKS_ORDER,
    route: 'quick-bookmarks',
  },
  {
    id: 'friendsSubmissions',
    component: FriendsSubmissions,
    orderPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_ORDER,
    route: 'friends-submissions',
  },
  {
    id: 'hotNodes',
    component: HotNodes,
    orderPath: CONFIG_PATHS.HOT_NODES_ORDER,
    route: 'hot-nodes',
  },
  { id: 'freshK', component: FreshK, orderPath: CONFIG_PATHS.FRESH_K_ORDER, route: 'fresh-k' },
  {
    id: 'latestSubmissions',
    component: LatestSubmissions,
    orderPath: CONFIG_PATHS.LATEST_SUBMISSIONS_ORDER,
    route: 'latest-submissions',
  },
]
