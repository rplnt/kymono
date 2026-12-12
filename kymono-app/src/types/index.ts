// Settings configuration types
export interface SettingTemplate {
  title: string
  name: string
  settings: SettingOption[]
}

export interface SettingOption {
  name: string
  description: string
  type: 'boolean' | 'enum' | 'modules'
  value: string | boolean | string[]
}

export interface ConfigJson {
  version: number
  template: SettingTemplate[]
}

// Bookmark types
export interface BookmarkCategory {
  name: string
  unread: number
  bookmarks: Bookmark[]
}

export interface Bookmark {
  id: string
  node: string
  name: string
  nameHtml: string
  unread: number
  hasDescendants: boolean
  visitedAt: Date | null
}

// Home page types
export interface MpnNode {
  id: string
  name: string
  count: number
}

export interface Person {
  userId: string
  login: string
  isFriend: boolean
  idleMinutes?: number
  idleSeconds?: number
  creatorImageUrl?: string
  locationId?: string
  location?: string
}

export interface LatestReply {
  id: string
  name: string
  parentId: string
  parentName: string
  creatorId: string
  login: string
  creatorImageUrl: string
  content: string
  createdAt: string
}

export interface FriendSubmission {
  id: string
  name: string
  parentId: string
  parentName: string
  creatorId: string
  login: string
  creatorImageUrl: string
  content: string
  createdAt: string
  karma: number
}

// Lists the server gives a page at a time, as many items as the reader's listing amount
export interface Page<T> {
  items: T[]
  /** Where the next page starts; null when this is the last one */
  nextOffset: number | null
}

// Mail types
export interface MailMessage {
  id: string
  fromId: string
  fromName: string
  toId: string
  toName: string
  text: string
  timestamp: string
  read: boolean
}

// Search index types
export interface SearchIndex {
  prefixIndex: Record<string, string[]>
  wordToIds: Record<string, string[]>
}

// Time range for bookmarks filter
export interface TimeRange {
  label: string
  minutes: number
}

// Node view types
export interface NodeAncestor {
  id: string
  name: string
}

export interface NodeData {
  id: string
  name: string
  nameHtml: string
  content: string
  parentId: string
  parentName: string
  creatorId: string
  owner: string
  templateId: string
  createdAt: Date
  updatedAt: Date | null
  karma: number
  nodeImageUrl: string
  creatorImageUrl: string
  ancestors: NodeAncestor[]
  canWrite: boolean
  childrenCount: number
  views: number
  givenK: boolean
  bookmarked: boolean
  /** The reader's role in the node ('master', 'op', ...), empty when they have none */
  permission: string
  /** The node is a user: it shows as a profile, its children are the user's wall */
  isUser: boolean
  /** How deep in the site the node is, counted as the depth of a comment is */
  depth: number
}

/** A node as its configuration form needs it (see parseConfigureJson) */
export interface NodeConfiguration {
  /** The node as the side panel shows it */
  node: NodeData
  id: string
  name: string
  content: string
  parentId: string
  /** The title and the parent may be changed */
  canConfigure: boolean
  canEditContent: boolean
  /** The content is source code (a template), which the server must store untouched */
  isCode: boolean
  anticsrf?: string
}

/** A user who has been in a node, as the node's stats list them */
export interface NodeVisitor {
  userId: string
  login: string
  imageUrl: string
  /** When they last showed the node; null if the server has no date */
  lastVisit: Date | null
  visits: number
  /** What is new in the node for them since their last visit */
  unread: number
  booked: boolean
  givenK: boolean
  /** Their role in the node ('master', 'op', 'ban', ...), empty when they have none */
  permission: string
}

/** Who has been in a node (see templates/stats.*.tpl) */
export interface NodeStats {
  /** The node as the side panel shows it */
  node: NodeData
  /** In the order the server lists them: most recent visit first */
  visitors: NodeVisitor[]
}

// Node comment/child types
export interface NodeComment {
  id: string
  parentId: string
  depth: number
  creatorId: string
  owner: string
  name: string
  content: string
  templateId: string
  createdAt: Date
  updatedAt: Date | null
  karma: number
  childrenCount: number
  creatorImageUrl: string
  isNew: boolean
  isOrphan: boolean
  contentChanged: boolean
  isHardlink: boolean
  givenK: boolean
}

// K (karma) item type
export interface KItem {
  id: string
  name: string
  content: string
  parentId: string
  parentName: string
  creatorId: string
  owner: string
  templateId: string
  createdAt: Date | null
  updatedAt: Date | null
  karma: number
  childrenCount: number
  creatorImageUrl: string
  givenK: boolean
}

/** The orders the site's search can give its results in, as its form names them. */
export type SearchOrder = 'default' | 'k' | 'node_views' | 'node_created'

/** A node the site's search found. */
export interface SearchResult {
  id: string
  name: string
  /** The content as plain text, all of it: it is filtered by, and a part around a match is shown */
  text: string
  creatorId: string
  owner: string
  createdAt: Date | null
  updatedAt: Date | null
  karma: number
  childrenCount: number
  creatorImageUrl: string
}

/** Which K of a node's subtree: all of it, the reader's own (my_K), or what the reader gave (given_K). */
export type NodeKType = 'k' | 'my_k' | 'given_k'

/** One page of a node's K list. */
export interface NodeKPage extends Page<KItem> {
  /** The node as the side panel shows it */
  node: NodeData
  anticsrf?: string
}

// Combined node + children response
export interface NodeResponse {
  node: NodeData
  /** The first page of them */
  children: Page<NodeComment>
  /** When the reader was here before: what came later is new. Reading the node moves it to now. */
  lastVisit?: Date
  anticsrf?: string
}
