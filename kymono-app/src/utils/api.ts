import type {
  BookmarkCategory,
  MpnNode,
  Person,
  LatestReply,
  NodeResponse,
  NodeComment,
  NodeConfiguration,
  NodeStats,
  NodeKPage,
  NodeKType,
  KItem,
  FriendSubmission,
  MailMessage,
  SearchOrder,
  SearchResult,
  Page,
} from '@/types'
import { config } from '@/config'
import { repliesCheckDue, replyTimesKnown } from './replyTimes'
import {
  parseMpnJson,
  parsePeopleUsers,
  parseBookmarksJson,
  parseNodeJson,
  parseChildJson,
  parseConfigureJson,
  parseStatsJson,
  parseKItem,
  parseLastKItem,
  parseReply,
  parseSubmission,
  parseMailMessage,
  parseSearchJson,
} from './parse'
import { parseServerDate } from './date'
import { nextPageOffset } from './paging'
import type { FilterQuery } from './nodeFilter'
import type {
  RawBookmarkCategory,
  RawPeopleItem,
  RawChild,
  RawNodeResponse,
  RawConfigureResponse,
  RawStatsResponse,
  RawKNode,
  RawKItem,
  RawLastKItem,
  RawReply,
  RawFriendSubmission,
  RawMailMessage,
  RawMailPage,
  RawSearchResponse,
} from './parse'

export { stripHtml, sanitizeMailHtml } from './html'

const FETCH_TIMEOUT_MS = 30_000
const CACHE_TTL_MS = 60_000

let requestCount = 0
export function getRequestCount(): number {
  return requestCount
}

export function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  requestCount++
  return fetch(input, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), ...init })
}

// ---------------------------------------------------------------------------
// Response cache
// ---------------------------------------------------------------------------

export type LastKInterval = '1h' | '1d' | '1w'

type CacheKey =
  | 'people'
  | 'replies'
  | 'bookmarks'
  | 'k'
  | 'friendsSubmissions'
  | 'mail'
  | `lastk-${LastKInterval}`

interface CacheEntry {
  data: unknown
  fetchedAt: number
  /** Order in which the request that produced this entry was started. */
  seq: number
}

interface InflightEntry {
  promise: Promise<unknown>
  forced: boolean
}

const cache = new Map<CacheKey, CacheEntry>()
const inflight = new Map<CacheKey, InflightEntry>()
let requestSeq = 0

/** Drop all cached responses and in-flight request tracking (used by tests). */
export function clearApiCache(): void {
  cache.clear()
  inflight.clear()
  nodeRequests.clear()
}

/**
 * Return cached data when it is fresh enough, otherwise load it, sharing one
 * request between concurrent callers. `force` skips the cache.
 */
function cachedFetch<T>(key: CacheKey, load: () => Promise<T>, force: boolean): Promise<T> {
  if (!force) {
    const entry = cache.get(key)
    if (entry && Date.now() - entry.fetchedAt < CACHE_TTL_MS) {
      return Promise.resolve(entry.data as T)
    }
  }

  // A forced caller only joins a request that was itself forced: one started without
  // force may predate whatever the user just did.
  const running = inflight.get(key)
  if (running && (running.forced || !force)) return running.promise as Promise<T>

  const seq = ++requestSeq
  const promise = load()
    .then((data) => {
      // Never let a slow, older request replace the result of a newer one.
      const current = cache.get(key)
      if (!current || current.seq < seq) cache.set(key, { data, fetchedAt: Date.now(), seq })
      return data
    })
    .finally(() => {
      if (inflight.get(key)?.promise === promise) inflight.delete(key)
    })
  inflight.set(key, { promise, forced: force })
  return promise
}

// ---------------------------------------------------------------------------
// Page fetching: every endpoint is an HTML page with JSON in <script id="kymono.*">
// ---------------------------------------------------------------------------

const templateUrl = (templateId: string) => `${config.apiBase}${config.base}${templateId}`

function extractJson<T>(html: string, id: string): T | null {
  const regex = new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`, 'i')
  const match = html.match(regex)
  if (!match) return null
  try {
    return JSON.parse(match[1])
  } catch {
    return null
  }
}

function requireJson<T>(html: string, id: string, what: string): T {
  const data = extractJson<T>(html, id)
  if (data === null) throw new Error(`Failed to parse ${what} data`)
  return data
}

const NO_PERMISSION = "you don't have permissions for viewing this data node"

/**
 * The JSON block of a page about a node. A page without it is one the reader may not see,
 * which is then the error; of any other, `failure` is.
 */
function requirePageJson<T>(html: string, id: string, failure: string): T {
  const data = extractJson<T>(html, id)
  if (!data) throw new Error(html.includes(NO_PERMISSION) ? NO_PERMISSION : failure)
  return data
}

const extractAnticsrf = (html: string): string | undefined =>
  extractJson<string>(html, 'kymono.anticsrf') || undefined

async function fetchPage(url: string, init?: RequestInit): Promise<string> {
  const response = await fetchWithTimeout(url, init)
  if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`)
  return response.text()
}

function formBody(fields: Record<string, string | undefined>): FormData {
  const formData = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) formData.append(name, value)
  }
  return formData
}

/**
 * POST a form. The server answers a successful write with a redirect, which
 * `redirect: 'manual'` surfaces as an opaque response instead of following it.
 */
function postForm(url: string, fields: Record<string, string | undefined>): Promise<Response> {
  return fetchWithTimeout(url, { method: 'POST', body: formBody(fields), redirect: 'manual' })
}

const isRedirect = (response: Response) => response.type === 'opaqueredirect'

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

interface PeopleData {
  nodes: MpnNode[]
  users: Person[]
}

function fetchPeopleRaw(force: boolean): Promise<PeopleData> {
  return cachedFetch(
    'people',
    async () => {
      const html = await fetchPage(templateUrl(config.templates.people))
      const data = requireJson<RawPeopleItem[]>(html, 'kymono.people', 'people')
      return { nodes: parseMpnJson(data), users: parsePeopleUsers(data) }
    },
    force
  )
}

export async function fetchMpnData(force = false): Promise<MpnNode[]> {
  return (await fetchPeopleRaw(force)).nodes
}

export async function fetchPeopleData(force = false): Promise<Person[]> {
  return (await fetchPeopleRaw(force)).users
}

export function fetchRepliesData(force = false): Promise<LatestReply[]> {
  return cachedFetch(
    'replies',
    async () => {
      const html = await fetchPage(templateUrl(config.templates.replies))
      // A page without the block is treated as "no replies" rather than an error.
      return (extractJson<RawReply[]>(html, 'kymono.replies') ?? []).map(parseReply)
    },
    force
  )
}

export function fetchBookmarksData(force = false): Promise<BookmarkCategory[]> {
  return cachedFetch(
    'bookmarks',
    async () => {
      const html = await fetchPage(templateUrl(config.templates.bookmarks))
      return parseBookmarksJson(
        requireJson<RawBookmarkCategory[]>(html, 'kymono.bookmarks', 'bookmarks')
      )
    },
    force
  )
}

export function fetchFriendsSubmissions(force = false): Promise<FriendSubmission[]> {
  return cachedFetch(
    'friendsSubmissions',
    async () => {
      const html = await fetchPage(templateUrl(config.templates.friendsSubmissions))
      return requireJson<RawFriendSubmission[]>(
        html,
        'kymono.friendsSubmissions',
        'friendsSubmissions'
      ).map(parseSubmission)
    },
    force
  )
}

export interface KDataResult extends Page<KItem> {
  /** Needed to give K from the list; absent if the deployed template predates it. */
  anticsrf?: string
}

function kPage(items: RawKItem[] | null, meta: RawKNode | null, offset: number): Page<KItem> {
  const parsed = (items || []).map(parseKItem)
  return {
    items: parsed,
    nextOffset: nextPageOffset(offset, parsed.length, Number(meta?.listing_amount) || 0),
  }
}

/** The first page of the site-wide K. The ones after it: fetchNodeK of the K node. */
export function fetchKData(force = false): Promise<KDataResult> {
  return cachedFetch(
    'k',
    async () => {
      const html = await fetchPage(`${config.apiBase}/id/${config.kNodeId}/${config.templates.k}`)
      const items = extractJson<RawKItem[]>(html, 'kymono.k')
      const meta = extractJson<RawKNode>(html, 'kymono.kNode')
      // An empty list comes as null: the block beside it tells that the page itself was read
      if (!items && !meta) throw new Error('Failed to parse k data')
      return { ...kPage(items, meta, 0), anticsrf: extractAnticsrf(html) }
    },
    force
  )
}

const LAST_K_HOURS: Record<Exclude<LastKInterval, '1h'>, string> = { '1d': '24', '1w': '168' }

export function fetchLastKData(
  interval: LastKInterval = '1h',
  force = false
): Promise<KDataResult> {
  return cachedFetch(
    `lastk-${interval}`,
    async () => {
      const url = templateUrl(config.templates.lastK)
      // The template defaults to the last hour; other intervals are requested by form.
      const html =
        interval === '1h'
          ? await fetchPage(url)
          : await fetchPage(url, {
              method: 'POST',
              body: formBody({ interval: LAST_K_HOURS[interval], template_event: 'Hour' }),
            })
      return {
        items: requireJson<RawLastKItem[]>(html, 'kymono.lastk', 'last K').map(parseLastKItem),
        // The server gives all of it
        nextOffset: null,
        anticsrf: extractAnticsrf(html),
      }
    },
    force
  )
}

export interface MailDataResult extends Page<MailMessage> {
  anticsrf?: string
  /** Whether the server gives mail by pages; a template that predates them gives the latest only */
  paged: boolean
}

async function loadMail(url: string, offset = 0, init?: RequestInit): Promise<MailDataResult> {
  const html = await fetchPage(url, init)
  const mail = extractJson<RawMailMessage[]>(html, 'kymono.mail')
  const page = extractJson<RawMailPage>(html, 'kymono.mailPage')
  // No mail comes as null: the block beside it tells that the page itself was read
  if (!mail && !page) throw new Error('Failed to parse mail data')
  const items = (mail || []).map(parseMailMessage)
  return {
    items,
    nextOffset: nextPageOffset(offset, items.length, Number(page?.listing_amount) || 0),
    anticsrf: extractAnticsrf(html),
    paged: page !== null,
  }
}

/** Reads the latest page of mail without marking any of it read. */
export function fetchMailData(force = false): Promise<MailDataResult> {
  return cachedFetch('mail', () => loadMail(templateUrl(config.templates.mail)), force)
}

/**
 * A page of mail older than the latest one, by how much mail is newer than it. With a login,
 * only the mail exchanged with that user, counted by itself: it is the filter of the site's
 * own mail form. Never cached, and marks nothing read.
 */
export function fetchOlderMail(offset: number, login?: string): Promise<MailDataResult> {
  return loadMail(templateUrl(config.templates.mail), offset, {
    method: 'POST',
    body: formBody({
      ...(login && { template_event: 'filter_by', search_type: 'mail_both', mail_to: login }),
      get_children_offset: String(offset),
    }),
  })
}

/**
 * Marks all mail addressed to the user as read and resets the count of new mail.
 *
 * The server does both when it shows its mail node to the user, whatever the template,
 * and has nothing finer: single messages or conversations cannot be marked. So this
 * reads the mail through that node, and resolves with the mail as it is afterwards.
 */
export function markMailRead(): Promise<MailDataResult> {
  // A request that is already running may be one that marks nothing: do not join it
  inflight.delete('mail')
  return cachedFetch(
    'mail',
    () => loadMail(`${config.apiBase}/id/${config.mailNodeId}/${config.templates.mail}`),
    true
  )
}

/**
 * One page of the children of a node. Linked nodes (hardlinks) are put among the others by
 * the server after it has counted them off, so only the others say how far the page got.
 */
function childrenPage(
  data: RawNodeResponse,
  offset: number,
  toComment: (raw: RawChild) => NodeComment
): Page<NodeComment> {
  const items = (data.children || []).map(toComment)
  const own = items.filter((child) => !child.isHardlink).length
  return {
    items,
    nextOffset: nextPageOffset(offset, items.length, Number(data.listing_amount) || 0, own),
  }
}

/**
 * A node shown through the app's node template. Once a check of the latest replies is due the
 * page is asked to tell their times too (`?replies=1`), which saves asking by a request of
 * its own: that one would move the reader from the node to the app's.
 */
async function fetchNodePage(nodeId: string, init?: RequestInit): Promise<string> {
  const asked = repliesCheckDue() ? '?replies=1' : ''
  const html = await fetchPage(
    `${config.apiBase}/id/${nodeId}/${config.templates.node}${asked}`,
    init
  )
  const replyTimes = extractJson<string[]>(html, 'kymono.replyTimes')
  if (Array.isArray(replyTimes)) replyTimesKnown(replyTimes)
  return html
}

const lastVisitOf = (data: RawNodeResponse) =>
  data.node.last_visit ? parseServerDate(data.node.last_visit) : undefined

const nodeRequests = new Map<string, Promise<NodeResponse>>()

/** Node pages are never cached, only deduplicated while a request is in flight. */
export function fetchNodeData(nodeId: string, templateId?: string): Promise<NodeResponse> {
  const effectiveTemplateId = templateId || config.templates.node
  const key = `${nodeId}/${effectiveTemplateId}`
  const running = nodeRequests.get(key)
  if (running) return running

  const promise = (async () => {
    const html =
      effectiveTemplateId === config.templates.node
        ? await fetchNodePage(nodeId)
        : await fetchPage(`${config.apiBase}/id/${nodeId}/${effectiveTemplateId}`)
    const data = requirePageJson<RawNodeResponse>(html, 'kymono.node', 'Failed to parse node data')
    const lastVisit = lastVisitOf(data)
    return {
      node: parseNodeJson(
        data.node,
        data.canWrite ?? false,
        Number(data.node_views) || 0,
        data.nodeImageUrl,
        data.creatorImageUrl
      ),
      children: childrenPage(data, 0, (c) => parseChildJson(c, lastVisit)),
      lastVisit,
      anticsrf: data.anticsrf,
    }
  })().finally(() => nodeRequests.delete(key))

  nodeRequests.set(key, promise)
  return promise
}

/**
 * A page of a node's children after the first one, to go under the `listed` ones.
 *
 * Every page the server shows counts as a visit, so it would have nothing new from the second
 * one on: what is new is told by `lastVisit`, from before the first. It also marks a comment as
 * cut off from its thread (an orphan) when its parent is on an earlier page, which is not so
 * when that one is listed.
 */
export async function fetchMoreChildren(
  nodeId: string,
  offset: number,
  listed: NodeComment[],
  lastVisit: Date | undefined
): Promise<Page<NodeComment>> {
  const html = await fetchNodePage(nodeId, {
    method: 'POST',
    body: formBody({ get_children_offset: String(offset) }),
  })
  const data = requirePageJson<RawNodeResponse>(html, 'kymono.node', 'Failed to parse node data')
  const listedIds = new Set(listed.map((comment) => comment.id))
  return childrenPage(data, offset, (c) =>
    parseChildJson(listedIds.has(c.node_parent) ? { ...c, orphan: 0 } : c, lastVisit)
  )
}

// What the site's filter form calls the two things the app filters by
const FILTER_SEARCH_TYPE: Record<FilterQuery['kind'], string> = {
  text: 'title_content',
  user: 'user',
}

/**
 * A page of the comments under a node that match a filter, from anywhere in the thread. It is
 * the site's own "filter_by", the node page asked for by form; `offset` counts the matches.
 */
export async function fetchFilteredChildren(
  nodeId: string,
  filter: FilterQuery,
  anticsrf: string | undefined,
  offset = 0
): Promise<Page<NodeComment>> {
  const html = await fetchNodePage(nodeId, {
    method: 'POST',
    body: formBody({
      template_event: 'filter_by',
      search_type: FILTER_SEARCH_TYPE[filter.kind],
      node_content: filter.value,
      get_children_offset: offset > 0 ? String(offset) : undefined,
      anticsrf,
    }),
  })
  const data = requirePageJson<RawNodeResponse>(
    html,
    'kymono.node',
    `Failed to filter node ${nodeId}`
  )
  const lastVisit = lastVisitOf(data)
  // A match whose parent is not a match comes marked as an orphan, as a comment cut off from
  // its thread is. Here every match is out of its thread, so the mark says nothing.
  return childrenPage(data, offset, (c) => parseChildJson({ ...c, orphan: 0 }, lastVisit))
}

/** What the configuration form of a node needs. Never cached: it is edited from. */
export async function fetchNodeConfiguration(nodeId: string): Promise<NodeConfiguration> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.configure}`)
  return parseConfigureJson(
    requirePageJson<RawConfigureResponse>(html, 'kymono.configure', 'Failed to parse node data')
  )
}

/** Who has been in a node. Never cached: it is what is happening now. */
export async function fetchNodeStats(nodeId: string): Promise<NodeStats> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.stats}`)
  return parseStatsJson(
    requirePageJson<RawStatsResponse>(html, 'kymono.stats', 'Failed to parse node stats')
  )
}

/**
 * One page of the K in a node's subtree. The server pages it by the reader's listing amount;
 * `offset` is where the page starts. Never cached: giving K changes it.
 */
export async function fetchNodeK(nodeId: string, kType: NodeKType, offset = 0): Promise<NodeKPage> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.k}`, {
    method: 'POST',
    body: formBody({
      k_type: kType === 'k' ? undefined : kType,
      get_children_offset: offset > 0 ? String(offset) : undefined,
    }),
  })
  const meta = requirePageJson<RawKNode>(html, 'kymono.kNode', 'Failed to parse node K')
  return {
    node: parseNodeJson(meta.node, false, 0, meta.nodeImageUrl, meta.creatorImageUrl),
    ...kPage(extractJson<RawKItem[]>(html, 'kymono.k'), meta, offset),
    anticsrf: extractAnticsrf(html),
  }
}

/**
 * One page of a search, as the site's search page makes it: on its node, with what its form posts.
 */
export async function fetchSearch(
  query: string,
  order: SearchOrder,
  offset = 0
): Promise<Page<SearchResult>> {
  const html = await fetchPage(
    `${config.apiBase}/id/${config.searchNodeId}/${config.templates.search}`,
    {
      method: 'POST',
      body: formBody({
        search: query,
        order_by: order,
        template_event: 'search',
        get_children_offset: offset > 0 ? String(offset) : undefined,
      }),
    }
  )
  const raw = requirePageJson<RawSearchResponse>(
    html,
    'kymono.search',
    'Failed to parse search results'
  )
  const items = parseSearchJson(raw)
  return {
    items,
    nextOffset: nextPageOffset(offset, items.length, Number(raw.listing_amount) || 0),
  }
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

/** Adds a child node; `kind` is what tells the server a submission from a friend node. */
async function addChildNode(
  parentNodeId: string,
  title: string,
  content: string,
  anticsrf: string,
  kind: Record<string, string>
): Promise<Response> {
  return postForm(`${config.apiBase}/id/${parentNodeId}`, {
    node_name: title,
    node_content: content,
    ...kind,
    node_parent: parentNodeId,
    event: 'add',
    anticsrf,
  })
}

export async function submitComment(
  parentNodeId: string,
  title: string,
  content: string,
  anticsrf: string
): Promise<void> {
  const response = await addChildNode(parentNodeId, title, content, anticsrf, {
    template_id: '4',
  })
  if (!isRedirect(response) && !response.ok) {
    throw new Error(`Failed to submit comment: ${response.status}`)
  }
}

/**
 * Adds the signed-in user as a friend of `userNodeId`. The friend link is a node under
 * the user's own node, and its content is what shows on their wall.
 */
export async function addFriend(
  userNodeId: string,
  title: string,
  content: string,
  anticsrf: string
): Promise<void> {
  const response = await addChildNode(userNodeId, title, content, anticsrf, {
    template_id: '8',
    external_link: 'session://friend',
  })
  if (!isRedirect(response) && !response.ok) {
    throw new Error(`Failed to add friend: ${response.status}`)
  }
}

export type GiveKarmaResult = 'ok' | 'nehul' | 'neda-sa'

export async function giveKarma(nodeId: string, anticsrf?: string): Promise<GiveKarmaResult> {
  const response = await postForm(`${config.apiBase}/id/${nodeId}/`, { event: 'K', anticsrf })
  if (isRedirect(response)) return 'ok'
  if (!response.ok) {
    throw new Error(`Failed to give K: ${response.status}`)
  }
  const text = await response.text()
  if (text.includes('uz to nehul')) return 'nehul'
  if (text.includes('musis byt prihlaseny') || text.includes("don't have permissions"))
    return 'neda-sa'
  return 'ok'
}

export async function toggleBookmark(
  nodeId: string,
  isCurrentlyBookmarked: boolean,
  anticsrf?: string
): Promise<boolean> {
  const response = await postForm(`${config.apiBase}/id/${nodeId}/`, {
    event: isCurrentlyBookmarked ? 'unbook' : 'book',
    anticsrf,
  })
  if (!isRedirect(response) && !response.ok) {
    throw new Error(`Failed to toggle bookmark: ${response.status}`)
  }
  // The list on the server just changed
  cache.delete('bookmarks')
  return !isCurrentlyBookmarked
}

export async function sendMail(toUserId: string, text: string, anticsrf: string): Promise<void> {
  const response = await postForm(`${config.apiBase}/id/${config.mailNodeId}`, {
    mail_to: toUserId,
    mail_to_type: 'id',
    mail_text: text,
    event: 'send',
    anticsrf,
  })
  if (!isRedirect(response) && !response.ok) {
    throw new Error(`Failed to send mail: ${response.status}`)
  }
}

/**
 * The events of the site's own configure form. A redirect only says the request was
 * taken: whether the node changed shows when it is read again.
 */
async function configureNode(
  node: NodeConfiguration,
  fields: Record<string, string | undefined>
): Promise<void> {
  const response = await postForm(`${config.apiBase}/id/${node.id}/`, {
    ...fields,
    anticsrf: node.anticsrf,
  })
  if (!isRedirect(response) && !response.ok) {
    throw new Error(`Failed to configure node: ${response.status}`)
  }
}

export function updateNodeTitle(node: NodeConfiguration, title: string): Promise<void> {
  return configureNode(node, { node_name: title, event: 'configure_node_name' })
}

export function updateNodeContent(node: NodeConfiguration, content: string): Promise<void> {
  return configureNode(node, {
    node_content: content,
    // The site's form has this ticked for templates
    code: node.isCode ? 'yes' : undefined,
    event: 'configure_content',
  })
}

export function moveNodeToBin(node: NodeConfiguration): Promise<void> {
  return configureNode(node, { new_parent: config.binNodeId, event: 'set_parent' })
}

// ---------------------------------------------------------------------------
// Data the backend embeds in the host page (templates/deploy.tpl)
// ---------------------------------------------------------------------------

export function getUserIdFromDom(): string | null {
  const el = document.querySelector('script#kymono\\.userId')
  return el?.textContent?.trim() || null
}

/** The signed-in user's login, a JSON string; null where the host page does not carry it yet */
export function getUserNameFromDom(): string | null {
  const text = document.querySelector('script#kymono\\.userName')?.textContent?.trim()
  if (!text) return null
  try {
    const name: unknown = JSON.parse(text)
    return typeof name === 'string' && name ? name : null
  } catch {
    return null
  }
}

// All friends (not just online), used to highlight friend comments
export function getFriendMapFromDom(): Record<string, boolean> {
  const el = document.querySelector('script#kymono\\.friendList')
  if (!el?.textContent) return {}
  try {
    return JSON.parse(el.textContent)
  } catch {
    return {}
  }
}
