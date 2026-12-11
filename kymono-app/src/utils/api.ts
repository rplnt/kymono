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
  SearchPage,
} from '@/types'
import { config } from '@/config'
import {
  parseMpnJson,
  parsePeopleUsers,
  parseBookmarksJson,
  parseNodeJson,
  parseChildJson,
  parseConfigureJson,
  parseStatsJson,
  parseNodeKJson,
  parseKItem,
  parseLastKItem,
  parseReply,
  parseSubmission,
  parseMailMessage,
  parseSearchJson,
} from './parse'
import { parseServerDate } from './date'
import type { FilterQuery } from './nodeFilter'
import type {
  RawBookmarkCategory,
  RawPeopleItem,
  RawNodeResponse,
  RawConfigureResponse,
  RawStatsResponse,
  RawKNode,
  RawKItem,
  RawLastKItem,
  RawReply,
  RawFriendSubmission,
  RawMailMessage,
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

export interface KDataResult {
  items: KItem[]
  /** Needed to give K from the list; absent if the deployed template predates it. */
  anticsrf?: string
}

export function fetchKData(force = false): Promise<KDataResult> {
  return cachedFetch(
    'k',
    async () => {
      const html = await fetchPage(`${config.apiBase}/id/${config.kNodeId}/${config.templates.k}`)
      const items = extractJson<RawKItem[]>(html, 'kymono.k')
      // An empty list comes as null: the block beside it tells that the page itself was read
      if (!items && !extractJson<RawKNode>(html, 'kymono.kNode')) {
        throw new Error('Failed to parse k data')
      }
      return {
        items: (items || []).map(parseKItem),
        anticsrf: extractAnticsrf(html),
      }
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
        anticsrf: extractAnticsrf(html),
      }
    },
    force
  )
}

export interface MailDataResult {
  messages: MailMessage[]
  anticsrf?: string
}

async function loadMail(url: string): Promise<MailDataResult> {
  const html = await fetchPage(url)
  return {
    messages: requireJson<RawMailMessage[]>(html, 'kymono.mail', 'mail').map(parseMailMessage),
    anticsrf: extractAnticsrf(html),
  }
}

/** Reads the mail without marking any of it read. */
export function fetchMailData(force = false): Promise<MailDataResult> {
  return cachedFetch('mail', () => loadMail(templateUrl(config.templates.mail)), force)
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

const NO_PERMISSION = "you don't have permissions for viewing this data node"

const nodeRequests = new Map<string, Promise<NodeResponse>>()

/** Node pages are never cached, only deduplicated while a request is in flight. */
export function fetchNodeData(nodeId: string, templateId?: string): Promise<NodeResponse> {
  const effectiveTemplateId = templateId || config.templates.node
  const key = `${nodeId}/${effectiveTemplateId}`
  const running = nodeRequests.get(key)
  if (running) return running

  const promise = (async () => {
    const response = await fetchWithTimeout(`${config.apiBase}/id/${nodeId}/${effectiveTemplateId}`)
    if (!response.ok) {
      throw new Error(`Failed to fetch node ${nodeId}: ${response.status}`)
    }

    const html = await response.text()
    const data = extractJson<RawNodeResponse>(html, 'kymono.node')

    if (!data) {
      if (html.includes(NO_PERMISSION)) throw new Error(NO_PERMISSION)
      throw new Error('Failed to parse node data')
    }

    const lastVisit = data.node.last_visit ? parseServerDate(data.node.last_visit) : undefined
    return {
      node: parseNodeJson(
        data.node,
        data.canWrite ?? false,
        Number(data.node_views) || 0,
        data.nodeImageUrl,
        data.creatorImageUrl
      ),
      children: (data.children || []).map((c) => parseChildJson(c, lastVisit)),
      listingAmount: data.listing_amount,
      offset: data.offset,
      anticsrf: data.anticsrf,
    }
  })().finally(() => nodeRequests.delete(key))

  nodeRequests.set(key, promise)
  return promise
}

// What the site's filter form calls the two things the app filters by
const FILTER_SEARCH_TYPE: Record<FilterQuery['kind'], string> = {
  text: 'title_content',
  user: 'user',
}

/**
 * The comments under a node that match a filter: all of them at once, from anywhere in
 * the thread. It is the site's own "filter_by", the node page asked for by form.
 */
export async function fetchFilteredChildren(
  nodeId: string,
  filter: FilterQuery,
  anticsrf: string | undefined
): Promise<NodeComment[]> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.node}`, {
    method: 'POST',
    body: formBody({
      template_event: 'filter_by',
      search_type: FILTER_SEARCH_TYPE[filter.kind],
      node_content: filter.value,
      anticsrf,
    }),
  })
  const data = extractJson<RawNodeResponse>(html, 'kymono.node')
  if (!data) {
    throw new Error(
      html.includes(NO_PERMISSION) ? NO_PERMISSION : `Failed to filter node ${nodeId}`
    )
  }
  const lastVisit = data.node.last_visit ? parseServerDate(data.node.last_visit) : undefined
  // A match whose parent is not a match comes marked as an orphan, as a comment cut off from
  // its thread is. Here every match is out of its thread, so the mark says nothing.
  return (data.children || []).map((c) => parseChildJson({ ...c, orphan: 0 }, lastVisit))
}

/** What the configuration form of a node needs. Never cached: it is edited from. */
export async function fetchNodeConfiguration(nodeId: string): Promise<NodeConfiguration> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.configure}`)
  const data = extractJson<RawConfigureResponse>(html, 'kymono.configure')
  if (!data) {
    throw new Error(html.includes(NO_PERMISSION) ? NO_PERMISSION : 'Failed to parse node data')
  }
  return parseConfigureJson(data)
}

/** Who has been in a node. Never cached: it is what is happening now. */
export async function fetchNodeStats(nodeId: string): Promise<NodeStats> {
  const html = await fetchPage(`${config.apiBase}/id/${nodeId}/${config.templates.stats}`)
  const data = extractJson<RawStatsResponse>(html, 'kymono.stats')
  if (!data) {
    throw new Error(html.includes(NO_PERMISSION) ? NO_PERMISSION : 'Failed to parse node stats')
  }
  return parseStatsJson(data)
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
  const meta = extractJson<RawKNode>(html, 'kymono.kNode')
  if (!meta) {
    throw new Error(html.includes(NO_PERMISSION) ? NO_PERMISSION : 'Failed to parse node K')
  }
  return parseNodeKJson(meta, extractJson<RawKItem[]>(html, 'kymono.k'), extractAnticsrf(html))
}

/**
 * One search, as the site's search page makes it: on its node, with what its form posts.
 * The server gives one page of results, as many as the reader's listing amount; there is no paging.
 */
export async function fetchSearch(query: string, order: SearchOrder): Promise<SearchPage> {
  const html = await fetchPage(
    `${config.apiBase}/id/${config.searchNodeId}/${config.templates.search}`,
    {
      method: 'POST',
      body: formBody({ search: query, order_by: order, template_event: 'search' }),
    }
  )
  const raw = extractJson<RawSearchResponse>(html, 'kymono.search')
  if (!raw) {
    throw new Error(html.includes(NO_PERMISSION) ? NO_PERMISSION : 'Failed to parse search results')
  }
  return parseSearchJson(raw)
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
