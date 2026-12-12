import { CONFIG_PATHS } from '@/config'
import { QuickBookmarks } from '@/components/QuickBookmarks'
import { MpnModule } from '@/components/MpnModule'
import { FriendsSubmissions } from '@/components/FriendsSubmissions'
import { LatestSubmissions } from '@/components/LatestSubmissions'
import { HotNodes } from '@/components/HotNodes'
import { FreshK } from '@/components/FreshK'
import type { ModuleProps } from '@/components/HomeModule'

export type ModuleId =
  | 'quickBookmarks'
  | 'mpn'
  | 'friendsSubmissions'
  | 'latestSubmissions'
  | 'hotNodes'
  | 'freshK'

export interface ModuleConfig {
  id: ModuleId
  label: string
  /**
   * Its button in the menu: the letter says what kind of thing it is and may repeat (K is
   * also the K page), the word under it tells which one.
   */
  letter: string
  word: string
  component: React.ComponentType<ModuleProps>
  /** Path segment of the module's own page: /module/<route> */
  route: string
  /** Setting: shown on Home */
  enabledPath: string
  /** Setting: its own page has a button in the menu, whether it is on Home or not */
  menuPath: string
  orderPath: string
  /** Only for modules that let the user choose how much they show on Home */
  countPath?: string
  maxPath?: string
}

export const MODULES: ModuleConfig[] = [
  {
    id: 'mpn',
    label: 'Most Populated Nodes',
    letter: 'M',
    word: 'mpn',
    component: MpnModule,
    route: 'mpn',
    enabledPath: CONFIG_PATHS.MPN_ENABLED,
    menuPath: CONFIG_PATHS.MPN_MENU,
    orderPath: CONFIG_PATHS.MPN_ORDER,
  },
  {
    id: 'quickBookmarks',
    label: 'Quick Bookmarks',
    letter: 'B',
    word: 'quick',
    component: QuickBookmarks,
    route: 'quick-bookmarks',
    enabledPath: CONFIG_PATHS.QUICK_BOOKMARKS_ENABLED,
    menuPath: CONFIG_PATHS.QUICK_BOOKMARKS_MENU,
    orderPath: CONFIG_PATHS.QUICK_BOOKMARKS_ORDER,
  },
  {
    id: 'friendsSubmissions',
    label: "Friends' Submissions",
    letter: 'L',
    word: 'friends',
    component: FriendsSubmissions,
    route: 'friends-submissions',
    enabledPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_ENABLED,
    menuPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_MENU,
    orderPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_ORDER,
    countPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_COUNT,
    maxPath: CONFIG_PATHS.FRIENDS_SUBMISSIONS_MAX,
  },
  {
    id: 'hotNodes',
    label: 'Hot Nodes',
    letter: 'N',
    word: 'hot',
    component: HotNodes,
    route: 'hot-nodes',
    enabledPath: CONFIG_PATHS.HOT_NODES_ENABLED,
    menuPath: CONFIG_PATHS.HOT_NODES_MENU,
    orderPath: CONFIG_PATHS.HOT_NODES_ORDER,
  },
  {
    id: 'freshK',
    label: 'Fresh K',
    letter: 'K',
    word: 'fresh',
    component: FreshK,
    route: 'fresh-k',
    enabledPath: CONFIG_PATHS.FRESH_K_ENABLED,
    menuPath: CONFIG_PATHS.FRESH_K_MENU,
    orderPath: CONFIG_PATHS.FRESH_K_ORDER,
  },
  {
    id: 'latestSubmissions',
    label: 'Latest Submissions',
    letter: 'L',
    word: 'last',
    component: LatestSubmissions,
    route: 'latest-submissions',
    enabledPath: CONFIG_PATHS.LATEST_SUBMISSIONS_ENABLED,
    menuPath: CONFIG_PATHS.LATEST_SUBMISSIONS_MENU,
    orderPath: CONFIG_PATHS.LATEST_SUBMISSIONS_ORDER,
    countPath: CONFIG_PATHS.LATEST_SUBMISSIONS_COUNT,
    maxPath: CONFIG_PATHS.LATEST_SUBMISSIONS_MAX,
  },
]
