import type { TimeRange } from '@/types'

// API base URL: use mock server on localhost, same origin otherwise
const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
const apiBase = isLocalhost ? 'http://localhost:8099' : ''
const externalBase = isLocalhost ? 'https://kyberia.sk' : ''

export const config = {
  base: '/id/9301167/',
  name: 'KyMoNo',
  version: 'v2.2.3',
  apiBase,
  externalBase,
  templates: {
    bookmarks: '9300218',
    people: '9302170',
    replies: '9302167',
    node: '9300812',
    k: '9353808',
    friendsSubmissions: '9301246',
    mail: '9301411',
    lastK: '9301400',
    configure: '9352953',
    stats: '9353796',
    search: '9353972',
  },
  /**
   * The site's own views of a node, in the rows its sidebar shows them in.
   * The site's stats, by_visit, by_K and commanders are replaced by the app's own stats,
   * its K, my_K and given_K by the app's own K of the node.
   */
  nodeLists: [{ links: [{ label: 'polls', template: '1549314' }] }] as {
    links: { label: string; template: string }[]
  }[],
  /** The site's own views of what a user did, as its sidebar lists them for a user node. */
  userLists: [
    { label: 'movement', template: '1911535' },
    { label: 'forums', template: '1761254' },
    { label: 'submissions', template: '1573668' },
    { label: 'articles', template: '1773535' },
    { label: 'blogs', template: '1757556' },
    { label: 'datas', template: '1757626' },
    { label: 'K', template: '1752584' },
  ],
  /** The site's K page. The K template lists site-wide K there, and a node's own K anywhere else. */
  kNodeId: '15',
  /** The site's search node: the search template is used on it, as the site's search page is. */
  searchNodeId: '25',
  /** The site's mail. Mail is sent to it, and showing it is what marks mail read. */
  mailNodeId: '24',
  /** Parent of nodes that were thrown away. */
  binNodeId: '123456',
  mpnBlacklist: new Set([
    '884277',
    '4830026',
    '3777728',
    '5898094',
    '2176597',
    '3660841',
    '7465941',
    '1522695',
    '1569351',
    '7607525',
    '788016',
    '7194717',
    '7568906',
    '3579407',
    '8873929',
    '8894278',
    '5286347',
    '8340566',
    '9301167',
  ]),
}

export const TIME_RANGES: TimeRange[] = [
  { label: '24H', minutes: 24 * 60 },
  { label: '1W', minutes: 7 * 24 * 60 },
  { label: '1M', minutes: 30 * 24 * 60 },
  { label: '1Y', minutes: 365 * 24 * 60 },
  { label: 'ALL', minutes: 0 },
]

// Config paths for getConfigValue/setConfigValue
export const CONFIG_PATHS = {
  VERSION: 'version',
  FONT_SIZE: 'global.fontSize',
  DEFAULT_SCREEN: 'global.defaultScreen',
  MPN_ENABLED: 'home.mpnEnabled',
  MPN_ORDER: 'home.mpnOrder',
  MPN_MENU: 'home.mpnMenu',
  QUICK_BOOKMARKS_ENABLED: 'home.quickBookmarksEnabled',
  QUICK_BOOKMARKS_ORDER: 'home.quickBookmarksOrder',
  QUICK_BOOKMARKS_MENU: 'home.quickBookmarksMenu',
  INCLUDE_DESCENDANTS: 'bookmarks.includeDescendants',
  COMMENT_TOOLBAR: 'global.commentToolbar',
  FULL_TIMESTAMPS: 'global.fullTimestamps',
  K_PROGRESSIVE_DISPLAY: 'k.progressiveDisplay',
  K_AUTO_LOAD_SCROLL: 'k.autoLoadOnScroll',
  K_NSFW_FILTER: 'k.nsfwFilter',
  NODE_PROGRESSIVE_COMMENTS: 'node.progressiveComments',
  NODE_AUTO_LOAD_COMMENTS_SCROLL: 'node.autoLoadCommentsOnScroll',
  NODE_HIDE_TOPIC: 'node.hideTopic',
  NODE_HIDE_MOOD: 'node.hideMood',
  FRIENDS_SUBMISSIONS_ENABLED: 'home.friendsSubmissionsEnabled',
  FRIENDS_SUBMISSIONS_ORDER: 'home.friendsSubmissionsOrder',
  FRIENDS_SUBMISSIONS_MENU: 'home.friendsSubmissionsMenu',
  FRIENDS_SUBMISSIONS_COUNT: 'home.friendsSubmissionsCount',
  FRIENDS_SUBMISSIONS_MAX: 'home.friendsSubmissionsMax',
  LATEST_SUBMISSIONS_ENABLED: 'home.latestSubmissionsEnabled',
  LATEST_SUBMISSIONS_ORDER: 'home.latestSubmissionsOrder',
  LATEST_SUBMISSIONS_MENU: 'home.latestSubmissionsMenu',
  LATEST_SUBMISSIONS_COUNT: 'home.latestSubmissionsCount',
  LATEST_SUBMISSIONS_MAX: 'home.latestSubmissionsMax',
  RESPONSIVE_YOUTUBE: 'global.responsiveYoutube',
  RESPONSIVE_IMAGES: 'global.responsiveImages',
  IMAGE_TAP: 'global.imageTap',
  PAGE_WIDTH: 'global.pageWidth',
  MENU_POSITION: 'global.menuPosition',
  MENU_SHRINK: 'global.menuShrink',
  STICKY_HEADERS: 'global.stickyHeaders',
  HOT_NODES_ENABLED: 'home.hotNodesEnabled',
  HOT_NODES_ORDER: 'home.hotNodesOrder',
  HOT_NODES_MENU: 'home.hotNodesMenu',
  FRESH_K_ENABLED: 'home.freshKEnabled',
  FRESH_K_ORDER: 'home.freshKOrder',
  FRESH_K_MENU: 'home.freshKMenu',
  TWO_COLUMN_LAYOUT: 'home.twoColumnLayout',
  PULL_TO_REFRESH: 'global.pullToRefresh',
} as const

/** How wide the pages are on a large screen: the whole column, or a narrower one centred */
export type PageWidth = 'wide' | 'narrow'

/** Where the main menu is: over the page, or under it, in reach of the thumb */
export type MenuPosition = 'top' | 'bottom'

/** What a tap on an image in user-authored content does */
export type ImageTapMode = 'viewer' | 'menu' | 'off'

// Default module order (single source of truth)
export const DEFAULT_MODULE_ORDER: string[] = [
  'mpn',
  'quickBookmarks',
  'friendsSubmissions',
  'hotNodes',
  'freshK',
  'latestSubmissions',
]

/** A touch screen as the main way in: a phone, a tablet */
const touchFirst = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false)

// Default values for all config paths (single source of truth)
export const CONFIG_DEFAULTS: Record<string, unknown> = {
  [CONFIG_PATHS.FONT_SIZE]: 'S',
  [CONFIG_PATHS.DEFAULT_SCREEN]: 'H',
  [CONFIG_PATHS.FULL_TIMESTAMPS]: false,
  [CONFIG_PATHS.COMMENT_TOOLBAR]: true,
  [CONFIG_PATHS.RESPONSIVE_YOUTUBE]: true,
  [CONFIG_PATHS.RESPONSIVE_IMAGES]: true,
  [CONFIG_PATHS.IMAGE_TAP]: 'viewer',
  [CONFIG_PATHS.PAGE_WIDTH]: 'narrow',
  // Of the device, until chosen: in reach of the thumb on a touch screen. Read every time.
  get [CONFIG_PATHS.MENU_POSITION]() {
    return touchFirst() ? 'bottom' : 'top'
  },
  [CONFIG_PATHS.MENU_SHRINK]: false,
  [CONFIG_PATHS.STICKY_HEADERS]: true,
  [CONFIG_PATHS.QUICK_BOOKMARKS_ENABLED]: true,
  [CONFIG_PATHS.QUICK_BOOKMARKS_MENU]: false,
  [CONFIG_PATHS.MPN_ENABLED]: true,
  [CONFIG_PATHS.MPN_MENU]: false,
  [CONFIG_PATHS.FRIENDS_SUBMISSIONS_ENABLED]: true,
  [CONFIG_PATHS.FRIENDS_SUBMISSIONS_MENU]: false,
  [CONFIG_PATHS.FRIENDS_SUBMISSIONS_COUNT]: 5,
  [CONFIG_PATHS.FRIENDS_SUBMISSIONS_MAX]: 15,
  [CONFIG_PATHS.LATEST_SUBMISSIONS_ENABLED]: false,
  [CONFIG_PATHS.LATEST_SUBMISSIONS_MENU]: true,
  [CONFIG_PATHS.LATEST_SUBMISSIONS_COUNT]: 5,
  [CONFIG_PATHS.LATEST_SUBMISSIONS_MAX]: 15,
  [CONFIG_PATHS.HOT_NODES_ENABLED]: true,
  [CONFIG_PATHS.HOT_NODES_MENU]: false,
  [CONFIG_PATHS.FRESH_K_ENABLED]: true,
  [CONFIG_PATHS.FRESH_K_MENU]: false,
  [CONFIG_PATHS.TWO_COLUMN_LAYOUT]: true,
  [CONFIG_PATHS.INCLUDE_DESCENDANTS]: true,
  [CONFIG_PATHS.K_PROGRESSIVE_DISPLAY]: true,
  [CONFIG_PATHS.K_AUTO_LOAD_SCROLL]: true,
  [CONFIG_PATHS.K_NSFW_FILTER]: false,
  [CONFIG_PATHS.NODE_PROGRESSIVE_COMMENTS]: true,
  [CONFIG_PATHS.NODE_AUTO_LOAD_COMMENTS_SCROLL]: true,
  [CONFIG_PATHS.NODE_HIDE_TOPIC]: true,
  [CONFIG_PATHS.NODE_HIDE_MOOD]: true,
  [CONFIG_PATHS.PULL_TO_REFRESH]: true,
}
