import type {
  BookmarkCategory,
  Bookmark,
  MpnNode,
  Person,
  NodeData,
  NodeAncestor,
  NodeComment,
  NodeConfiguration,
  NodeStats,
  NodeVisitor,
  NodeKPage,
  KItem,
  LatestReply,
  FriendSubmission,
  MailMessage,
  SearchPage,
  SearchResult,
} from '@/types'
import { config } from '@/config'
import { parseServerDate, parseVisitDate } from './date'
import {
  stripHtml,
  sanitizeHtml,
  sanitizeHtmlWithText,
  applyNl2br,
  localizeKyberiaLinks,
  htmlToText,
} from './html'

export function getImageUrl(nodeId: string): string {
  if (!nodeId || nodeId.length < 2) return ''
  // On localhost the mock server has pictures of the mock users, and sends the rest to the site
  return `${config.apiBase}/images/nodes/${nodeId[0]}/${nodeId[1]}/${nodeId}.gif`
}

// Raw JSON types from server

export interface RawMpnItem {
  id: string
  name: string
}

export interface RawPeopleItem extends RawMpnItem {
  userId?: string
  login?: string
  friend?: boolean
  idleMinutes?: number
  idleSeconds?: number
  creatorImageUrl?: string
}

export interface RawBookmarkChild {
  id: string
  name: string
  unread: string | number
  hasDescendants: boolean
  lastVisit: string
}

export interface RawBookmarkCategory {
  id: string | null
  name: string
  unread: number | null
  children: RawBookmarkChild[]
}

interface RawNodeAncestor {
  link: string
  name: string
}

export interface RawNode {
  node_id: string
  node_name: string
  node_content: string
  node_parent: string
  node_parent_name: string
  node_creator: string
  owner: string
  template_id: string
  node_created: string
  node_updated: string | null
  k: string | number
  node_children_count: string | number
  ancestors: RawNodeAncestor[]
  nl2br?: string | number
  given_k?: string
  node_bookmark?: string
  last_visit?: string
  node_vector?: string
  [key: string]: unknown
}

export interface RawChild {
  node_id: string
  node_parent: string
  node_name: string
  node_content: string
  node_creator: string
  login: string
  template_id: string
  node_created: string
  node_updated: string | null
  k: string | number
  node_children_count: string | number
  depth: string | number
  orphan: number
  node_status?: string
  nl2br?: string | number
  given_k?: string
  [key: string]: unknown
}

export interface RawKItem {
  node_id: string
  node_name: string
  node_content: string
  node_parent: string
  parent_name: string
  node_creator: string
  creator: string
  template_id: string
  node_created: string
  node_updated: string | null
  k: string | number
  node_children_count: string | number
  nl2br: string | number
  given_k?: string
  [key: string]: unknown
}

export interface RawNodeResponse {
  node: RawNode
  nodeImageUrl?: string
  creatorImageUrl?: string
  canWrite: boolean
  anticsrf?: string
  listing_amount: number
  offset: number
  node_views: number | string
  children: RawChild[]
}

/** Emitted by templates/configure.*.tpl */
export interface RawConfigureResponse {
  node: RawNode
  /** The title and the parent may be changed */
  canConfigure: boolean
  canEditContent: boolean
  anticsrf?: string
}

export interface RawVisitor {
  userId: string
  login: string
  lastVisit: string | null
  visits: string | number | null
  unread: string | number | null
  booked: boolean
  givenK: boolean
  permission?: string | null
}

/** Emitted by templates/stats.*.tpl */
export interface RawStatsResponse {
  node: RawNode
  nodeImageUrl?: string
  creatorImageUrl?: string
  node_views: number | string
  visitors: RawVisitor[]
}

/** What templates/k.*.tpl emits beside the list (`kymono.k`) about where it comes from. */
export interface RawKNode {
  node: RawNode
  nodeImageUrl?: string
  creatorImageUrl?: string
  kType: string
  listing_amount: number | string
  offset: number | string
}

export interface RawReply {
  node_id: string
  node_name: string
  node_parent: string
  parent_name: string
  node_creator: string
  login: string
  node_content: string
  node_created: string
  creatorImageUrl?: string
}

export interface RawLastKItem {
  node_id: string
  node_name: string
  node_content: string
  node_parent: string
  node_parent_name: string
  node_creator: string
  node_creator_name: string
  count: string | number
  [key: string]: unknown
}

export interface RawFriendSubmission {
  node_id: string
  node_name: string
  node_parent: string
  parent_name: string
  node_creator: string
  login: string
  node_content: string
  node_created: string
  k: string | number
  creatorImageUrl?: string
}

export interface RawMailMessage {
  mail_id: string
  mail_from: string
  mail_from_name: string
  mail_to: string
  mail_to_name: string
  mail_text: string
  mail_timestamp: string
  mail_read: string
}

/** The server sends counts as strings or numbers depending on the query. */
function toInt(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value
  return (value && parseInt(value, 10)) || 0
}

const optionalDate = (value: string | null | undefined): Date | null =>
  value ? parseServerDate(value) : null

/** User-authored HTML as the app renders it: optional nl2br, kyberia links made app-local. */
const renderContent = (content: string | undefined, nl2br: unknown): string =>
  localizeKyberiaLinks(applyNl2br(content || '', nl2br))

/** Count users per node, keeping the order in which the server lists them. */
export function parseMpnJson(items: RawMpnItem[]): MpnNode[] {
  const nodeMap = new Map<string, { name: string; count: number }>()

  for (const item of items) {
    if (nodeMap.has(item.id)) {
      nodeMap.get(item.id)!.count++
    } else {
      nodeMap.set(item.id, { name: item.name, count: 1 })
    }
  }

  return Array.from(nodeMap.entries()).map(([id, { name, count }]) => ({ id, name, count }))
}

export function parsePeopleUsers(items: RawPeopleItem[]): Person[] {
  const seen = new Map<string, Person>()
  for (const item of items) {
    if (item.userId && item.login) {
      const existing = seen.get(item.userId)
      if (existing) {
        if (item.friend) existing.isFriend = true
      } else {
        seen.set(item.userId, {
          userId: item.userId,
          login: item.login,
          isFriend: item.friend === true,
          idleMinutes: item.idleMinutes,
          idleSeconds: item.idleSeconds,
          creatorImageUrl: item.creatorImageUrl || getImageUrl(item.userId),
          locationId: item.id,
          location: item.name,
        })
      }
    }
  }
  return Array.from(seen.values())
}

export function parseBookmarksJson(categories: RawBookmarkCategory[]): BookmarkCategory[] {
  const result: BookmarkCategory[] = []

  for (const cat of categories) {
    if (cat.children.length === 0) continue

    const bookmarks: Bookmark[] = cat.children.map((child, index) => {
      const { html: nameHtml, text: name } = sanitizeHtmlWithText(child.name)

      return {
        id: `bm-${cat.id || 'uncategorized'}-${index}`,
        node: child.id,
        name,
        nameHtml,
        unread: toInt(child.unread),
        hasDescendants: child.hasDescendants,
        visitedAt: parseVisitDate(child.lastVisit),
      }
    })

    result.push({
      name: cat.name || (cat.id === null ? 'uncategorized' : '...'),
      unread: cat.unread ?? 0,
      bookmarks,
    })
  }

  return result
}

/** The same test the site's own sidebar uses to tell a user from other nodes. */
function isUserNode(raw: RawNode): boolean {
  const link = raw.external_link
  return link === 'db://user' || link === 'session://user' || raw.template_id === '7'
}

export function parseNodeJson(
  raw: RawNode,
  canWrite: boolean,
  views: number = 0,
  nodeImageUrl?: string,
  creatorImageUrl?: string
): NodeData {
  const ancestors: NodeAncestor[] = (raw.ancestors || []).map((a) => ({
    id: a.link,
    name: stripHtml(a.name || ''),
  }))

  return {
    id: raw.node_id,
    name: stripHtml(raw.node_name || ''),
    nameHtml: sanitizeHtml(raw.node_name || ''),
    content: renderContent(raw.node_content, raw.nl2br),
    parentId: raw.node_parent,
    parentName: stripHtml(raw.node_parent_name || ''),
    creatorId: raw.node_creator,
    owner: raw.owner || '',
    templateId: raw.template_id,
    createdAt: parseServerDate(raw.node_created),
    updatedAt: optionalDate(raw.node_updated),
    karma: toInt(raw.k),
    nodeImageUrl: nodeImageUrl || getImageUrl(raw.node_id),
    creatorImageUrl: creatorImageUrl || getImageUrl(raw.node_creator),
    ancestors,
    canWrite,
    childrenCount: toInt(raw.node_children_count),
    views,
    givenK: raw.given_k === 'yes',
    bookmarked: raw.node_bookmark === 'yes',
    permission: typeof raw.node_permission === 'string' ? raw.node_permission : '',
    isUser: isUserNode(raw),
    depth: raw.node_vector?.length ?? 0,
  }
}

/**
 * A node as its configuration form needs it: title and content exactly as stored,
 * markup included, except that line ends are the ones a text field uses.
 */
export function parseConfigureJson(raw: RawConfigureResponse): NodeConfiguration {
  const { node } = raw
  const link = node.external_link
  return {
    node: parseNodeJson(node, false, Number(node.node_views) || 0),
    id: node.node_id,
    name: node.node_name ?? '',
    content: (node.node_content ?? '').replace(/\r\n?/g, '\n'),
    parentId: node.node_parent,
    canConfigure: raw.canConfigure === true,
    canEditContent: raw.canEditContent === true,
    isCode: typeof link === 'string' && link.includes('template://'),
    anticsrf: raw.anticsrf || undefined,
  }
}

export function parseVisitor(raw: RawVisitor): NodeVisitor {
  const lastVisit = optionalDate(raw.lastVisit)
  return {
    userId: String(raw.userId),
    login: raw.login ?? '',
    imageUrl: getImageUrl(String(raw.userId)),
    lastVisit: lastVisit && !isNaN(lastVisit.getTime()) ? lastVisit : null,
    visits: toInt(raw.visits),
    unread: toInt(raw.unread),
    booked: raw.booked === true,
    givenK: raw.givenK === true,
    permission: raw.permission ?? '',
  }
}

export function parseStatsJson(raw: RawStatsResponse): NodeStats {
  return {
    node: parseNodeJson(
      raw.node,
      false,
      Number(raw.node_views) || 0,
      raw.nodeImageUrl,
      raw.creatorImageUrl
    ),
    visitors: (raw.visitors || []).map(parseVisitor),
  }
}

export function parseNodeKJson(
  meta: RawKNode,
  items: RawKItem[] | null,
  anticsrf?: string
): NodeKPage {
  return {
    node: parseNodeJson(meta.node, false, 0, meta.nodeImageUrl, meta.creatorImageUrl),
    // The template prints null for a list with nothing in it
    items: (items || []).map(parseKItem),
    listingAmount: toInt(meta.listing_amount),
    offset: toInt(meta.offset),
    anticsrf,
  }
}

export function parseChildJson(raw: RawChild, lastVisit?: Date): NodeComment {
  const createdAt = parseServerDate(raw.node_created)
  const updatedAt = optionalDate(raw.node_updated)
  const isOrphan = raw.orphan === 1
  const isNew = lastVisit ? createdAt > lastVisit && !isOrphan : false
  const contentChanged = lastVisit && updatedAt ? updatedAt > lastVisit : false

  return {
    id: raw.node_id,
    parentId: raw.node_parent,
    depth: toInt(raw.depth),
    creatorId: raw.node_creator,
    owner: raw.login || '',
    name: stripHtml(raw.node_name || ''),
    content: renderContent(raw.node_content, raw.nl2br),
    templateId: raw.template_id,
    createdAt,
    updatedAt,
    karma: toInt(raw.k),
    childrenCount: toInt(raw.node_children_count),
    creatorImageUrl: getImageUrl(raw.node_creator),
    isNew,
    isOrphan,
    contentChanged,
    isHardlink: raw.node_status === 'linked',
    givenK: raw.given_k === 'yes',
  }
}

export function parseKItem(raw: RawKItem): KItem {
  return {
    id: raw.node_id,
    name: stripHtml(raw.node_name || ''),
    content: renderContent(raw.node_content, raw.nl2br),
    parentId: raw.node_parent,
    parentName: stripHtml(raw.parent_name || ''),
    creatorId: raw.node_creator,
    owner: raw.creator || '',
    templateId: raw.template_id,
    createdAt: parseServerDate(raw.node_created),
    updatedAt: optionalDate(raw.node_updated),
    karma: toInt(raw.k),
    childrenCount: toInt(raw.node_children_count),
    creatorImageUrl: getImageUrl(raw.node_creator),
    givenK: raw.given_k === 'yes',
  }
}

export function parseLastKItem(raw: RawLastKItem): KItem {
  return {
    id: raw.node_id,
    name: stripHtml(raw.node_name || ''),
    content: raw.node_content || '',
    parentId: raw.node_parent,
    parentName: stripHtml(raw.node_parent_name || ''),
    creatorId: raw.node_creator,
    owner: raw.node_creator_name || '',
    templateId: '',
    createdAt: null,
    updatedAt: null,
    karma: toInt(raw.count),
    childrenCount: 0,
    creatorImageUrl: getImageUrl(raw.node_creator),
    givenK: raw.given_k === 'yes',
  }
}

export function parseReply(raw: RawReply): LatestReply {
  return {
    id: raw.node_id,
    name: stripHtml(raw.node_name || ''),
    parentId: raw.node_parent,
    parentName: stripHtml(raw.parent_name || ''),
    creatorId: raw.node_creator,
    login: raw.login,
    creatorImageUrl: raw.creatorImageUrl || getImageUrl(raw.node_creator),
    content: stripHtml(raw.node_content || ''),
    createdAt: raw.node_created,
  }
}

export function parseSubmission(raw: RawFriendSubmission): FriendSubmission {
  return { ...parseReply(raw), karma: toInt(raw.k) }
}

export function parseMailMessage(raw: RawMailMessage): MailMessage {
  return {
    id: raw.mail_id,
    fromId: raw.mail_from,
    fromName: raw.mail_from_name,
    toId: raw.mail_to,
    toName: raw.mail_to_name,
    text: raw.mail_text,
    timestamp: raw.mail_timestamp,
    read: raw.mail_read === 'yes',
  }
}

/** A row of the site's search: node fields only, as its get_search gives them. */
export interface RawSearchResult {
  node_id: string
  node_name: string
  node_content: string
  node_creator: string
  node_creator_name?: string
  /** Missing (null) on some old nodes */
  node_created: string | null
  /** null, or all zeroes, when never changed */
  node_updated: string | null
  node_children_count?: string | number
  k?: string | number
  nl2br?: string | number
}

/**
 * What templates/search.*.tpl emits: the page size, and the results (null for none). An
 * older template printed get_search whole, which json_encode makes an object, not a list,
 * when its keys are not 0, 1, 2…
 */
export interface RawSearchResponse {
  listing_amount: string | number
  results: RawSearchResult[] | Record<string, RawSearchResult> | null | false
}

/** The results as a list, whatever the template printed them as */
function searchRows(results: RawSearchResponse['results']): RawSearchResult[] {
  if (Array.isArray(results)) return results
  // An object's rows, though numeric keys come in their own order, not the server's
  if (results && typeof results === 'object') return Object.values(results)
  return []
}

/** A date the server gave, or null for none: a missing one, all zeroes, or one that does not parse. */
function knownDate(value: string | null | undefined): Date | null {
  if (!value || value.startsWith('0000')) return null
  const date = parseServerDate(value)
  return isNaN(date.getTime()) ? null : date
}

export function parseSearchResult(raw: RawSearchResult): SearchResult {
  const created = knownDate(raw.node_created)
  const updated = knownDate(raw.node_updated)
  return {
    id: raw.node_id,
    name: stripHtml(raw.node_name || ''),
    text: htmlToText(raw.node_content || ''),
    creatorId: raw.node_creator,
    owner: raw.node_creator_name || '',
    // Without a creation date, the last change is the best there is
    createdAt: created ?? updated,
    updatedAt: created ? updated : null,
    karma: toInt(raw.k),
    childrenCount: toInt(raw.node_children_count),
    creatorImageUrl: getImageUrl(raw.node_creator),
  }
}

export function parseSearchJson(raw: RawSearchResponse): SearchPage {
  return {
    results: searchRows(raw.results).map(parseSearchResult),
    listingAmount: toInt(raw.listing_amount),
  }
}
