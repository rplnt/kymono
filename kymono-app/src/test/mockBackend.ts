// In-memory stand-in for the kyberia backend, installed as global.fetch.
//
// It serves the same thing the Smarty templates do: an HTML page with the
// payload embedded as <script type="application/json" id="kymono.*">. Tests
// describe the data they need, render the app, and inspect `requests` to see
// what was sent.
//
//   const backend = mockBackend({ k: rawKItems(6) })
//   renderApp('/k')
//   ...
//   expect(backend.posts('/id/601/')).toHaveLength(1)
import { config } from '@/config'
import type { NodeKType } from '@/types'
import type {
  RawBookmarkCategory,
  RawChild,
  RawConfigureResponse,
  RawFriendSubmission,
  RawKItem,
  RawLastKItem,
  RawMailMessage,
  RawNode,
  RawNodeResponse,
  RawPeopleItem,
  RawReply,
  RawSearchResult,
  RawStatsResponse,
  RawVisitor,
} from '@/utils/parse'
import { rawNode, TEST_ANTICSRF, TEST_USER_ID } from './fixtures'

export interface BackendData {
  people: RawPeopleItem[]
  replies: RawReply[]
  bookmarks: RawBookmarkCategory[]
  /** Site-wide K, as the K template lists it on the site's K node. */
  k: RawKItem[]
  lastK: RawLastKItem[]
  submissions: RawFriendSubmission[]
  mail: RawMailMessage[]
  /** Unread count returned by /ajax/check_new_mail.php */
  mailCount: number
  /** Node pages keyed by node id. Unknown ids get the "no permissions" page. */
  nodes: Record<string, RawNodeResponse>
  /** Who has been in a node, keyed by node id, as its stats list them. */
  visitors: Record<string, RawVisitor[]>
  /** K of a node's subtree, keyed by node id, then by which K (k_type) it is. */
  nodeK: Record<string, Partial<Record<NodeKType, RawKItem[]>>>
  /** The reader's listing amount: the page size of K, mail and a search. A node carries its own. */
  listingAmount: number
  /** What the site's search looks through, in the order its default order gives it. */
  searchable: RawSearchResult[]
}

export interface RecordedRequest {
  method: string
  path: string
  /** Form fields of a POST body (empty for GET). */
  form: Record<string, string>
  /** What follows the "?" of the address. */
  query: Record<string, string>
}

export interface MockResponse {
  status?: number
  /** 'opaqueredirect' is what fetch reports for a 302 with redirect: 'manual'. */
  type?: ResponseType
  body?: string
}

type Handler = (
  req: RecordedRequest
) => MockResponse | Promise<MockResponse> | undefined | Promise<undefined>

export interface MockBackend {
  /** Mutable: change it mid-test to simulate new data arriving on the server. */
  data: BackendData
  requests: RecordedRequest[]
  gets: (path?: string) => RecordedRequest[]
  posts: (path?: string) => RecordedRequest[]
  /**
   * Override the response for a path (exact string or RegExp on the pathname).
   * Return a promise to control timing, or undefined to fall through to the default.
   */
  on: (path: string | RegExp, handler: Handler) => void
  fetch: jest.Mock
}

/** Wrap a payload the way the server templates do. */
export function jsonScript(id: string, payload: unknown): string {
  // PHP's json_encode escapes "/" so a payload can never close the script tag early.
  const json = JSON.stringify(payload).replace(/<\//g, '<\\/')
  return `<script type="application/json" id="${id}">\n${json}\n</script>`
}

export const NO_PERMISSION_PAGE =
  "<html><body>you don't have permissions for viewing this data node</body></html>"

/** A promise plus its resolve/reject, for tests that need to order responses by hand. */
export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function toResponse(mock: MockResponse): Response {
  const status = mock.status ?? 200
  const type = mock.type ?? 'basic'
  const body = mock.body ?? ''
  return {
    ok: type !== 'opaqueredirect' && status >= 200 && status < 300,
    status: type === 'opaqueredirect' ? 0 : status,
    type,
    text: () => Promise.resolve(body),
    json: () => Promise.resolve(JSON.parse(body)),
  } as Response
}

/** What templates/configure.*.tpl emits: the node and what the signed-in user may change. */
function configurePage(node: RawNode): RawConfigureResponse {
  const canConfigure = node.node_creator === TEST_USER_ID || node.node_permission === 'master'
  return {
    node,
    canConfigure,
    canEditContent: canConfigure || node.node_permission === 'op',
    anticsrf: TEST_ANTICSRF,
  }
}

/** What templates/stats.*.tpl emits: the node and who has been in it. */
function statsPage(node: RawNodeResponse, visitors: RawVisitor[]): RawStatsResponse {
  return { node: node.node, node_views: node.node_views, visitors }
}

/** The page of a list that a form asks for (get_children_offset), or the first one. */
function pageOf<T>(items: T[], form: Record<string, string>, listingAmount: number) {
  const offset = Number(form.get_children_offset) || 0
  return { offset, page: items.slice(offset, offset + listingAmount) }
}

/**
 * What templates/node.*.tpl emits: a page of the children, by the node's listing_amount. One
 * whose parent is on another page is marked as an orphan. Showing the node was a visit, so by a
 * page after the first one the last visit is now.
 */
function nodePage(
  data: RawNodeResponse,
  children: RawChild[],
  form: Record<string, string>
): string {
  const { offset, page } = pageOf(children, form, Number(data.listing_amount))
  const ids = new Set([data.node.node_id, ...page.map((c) => c.node_id)])
  return jsonScript('kymono.node', {
    ...data,
    node: offset > 0 ? { ...data.node, last_visit: '2099-01-01 00:00:00' } : data.node,
    offset,
    children: page.map((c) => (ids.has(c.node_parent) ? c : { ...c, orphan: 1 })),
  })
}

/** What templates/mail.*.tpl emits: a page of the mail, or of that exchanged with one user. */
function mailPage(
  mail: RawMailMessage[],
  form: Record<string, string>,
  listingAmount: number
): string {
  const login = form.template_event === 'filter_by' ? form.mail_to : null
  const listed = login
    ? mail.filter((m) => m.mail_from_name === login || m.mail_to_name === login)
    : mail
  const { offset, page } = pageOf(listed, form, listingAmount)
  return (
    jsonScript('kymono.mail', page.length ? page : null) +
    jsonScript('kymono.mailPage', { listing_amount: listingAmount, offset })
  )
}

/**
 * What templates/k.*.tpl emits on the site's K node: a page of the site-wide K (null when empty,
 * as json_encode prints an empty result), beside the node.
 */
function siteKPage(items: RawKItem[], form: Record<string, string>, listingAmount: number): string {
  const { offset, page } = pageOf(items, form, listingAmount)
  return (
    jsonScript('kymono.k', page.length ? page : null) +
    jsonScript('kymono.kNode', {
      node: rawNode({ node_id: config.kNodeId, node_name: 'K' }),
      kType: '',
      listing_amount: listingAmount,
      offset,
    })
  )
}

/**
 * What templates/k.*.tpl emits for any other node: one page of the asked-for K (null when
 * empty), and the node it is of.
 */
function nodeKPage(
  node: RawNodeResponse,
  lists: Partial<Record<NodeKType, RawKItem[]>>,
  form: Record<string, string>,
  listingAmount: number
): string {
  const kType: NodeKType = form.k_type === 'my_k' || form.k_type === 'given_k' ? form.k_type : 'k'
  const { offset, page } = pageOf(lists[kType] ?? [], form, listingAmount)
  return (
    jsonScript('kymono.k', page.length ? page : null) +
    jsonScript('kymono.kNode', {
      node: node.node,
      kType: kType === 'k' ? '' : kType,
      listing_amount: listingAmount,
      offset,
    })
  )
}

/**
 * What templates/search.*.tpl emits on the search node: one page of what has every word
 * searched for in its title or content (null for none, and for less than 2 characters).
 */
function searchPage(
  searchable: RawSearchResult[],
  form: Record<string, string>,
  listingAmount: number
): string {
  const query = form.search ?? ''
  const asked = Number(form.get_children_offset) || 0
  let found: RawSearchResult[] | null = null
  if (query.replace(/\s/g, '').length >= 2) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const matches = searchable.filter((r) =>
      words.every((w) => `${r.node_name}\n${r.node_content}`.toLowerCase().includes(w))
    )
    const num = (v: string | number | undefined) => Number(v) || 0
    if (form.order_by === 'k') matches.sort((a, b) => num(b.k) - num(a.k))
    if (form.order_by === 'node_created') {
      matches.sort((a, b) => (b.node_created ?? '').localeCompare(a.node_created ?? ''))
    }
    // Views are not in a result: the default order stands in for them
    found = pageOf(matches, form, listingAmount).page
  }
  return jsonScript('kymono.search', {
    listing_amount: listingAmount,
    offset: asked,
    results: found && found.length ? found : null,
  })
}

function configureNode(node: RawNode, form: Record<string, string>): void {
  if (form.event === 'configure_node_name') node.node_name = form.node_name
  if (form.event === 'configure_content') node.node_content = form.node_content
  if (form.event === 'set_parent') node.node_parent = form.new_parent
}

/** The site's own filter of a node's children: one needle, looked for in one place. */
function filterChildren(children: RawChild[], form: Record<string, string>): RawChild[] {
  const needle = (form.node_content ?? '').toLowerCase()
  const has = (text: string) => text.toLowerCase().includes(needle)
  return children.filter((child) => {
    switch (form.search_type) {
      case 'user':
        // The whole login, not a part of it
        return child.login.toLowerCase() === needle
      case 'title':
        return has(child.node_name)
      case 'content':
        return has(child.node_content)
      default:
        return has(child.node_name) || has(child.node_content)
    }
  })
}

export function mockBackend(initial: Partial<BackendData> = {}): MockBackend {
  const data: BackendData = {
    people: [],
    replies: [],
    bookmarks: [],
    k: [],
    lastK: [],
    submissions: [],
    mail: [],
    mailCount: 0,
    nodes: {},
    visitors: {},
    nodeK: {},
    listingAmount: 23,
    searchable: [],
    ...initial,
  }
  const requests: RecordedRequest[] = []
  const overrides: { path: string | RegExp; handler: Handler }[] = []
  const t = config.templates
  const base = config.base // '/id/<app node>/'
  const anticsrf = jsonScript('kymono.anticsrf', TEST_ANTICSRF)

  // What templates/node.*.tpl adds to a page asked for with ?replies=1
  const replyTimes = (req: RecordedRequest) =>
    req.query.replies
      ? jsonScript(
          'kymono.replyTimes',
          data.replies.map((reply) => reply.node_created)
        )
      : ''

  const defaultResponse = (req: RecordedRequest): MockResponse => {
    const { method, path } = req

    if (path === '/ajax/check_new_mail.php') return { body: String(data.mailCount) }

    if (path.startsWith(base)) {
      const template = path.slice(base.length)
      switch (template) {
        case t.people:
          return { body: jsonScript('kymono.people', data.people) }
        case t.replies:
          return { body: jsonScript('kymono.replies', data.replies) }
        case t.bookmarks:
          return { body: jsonScript('kymono.bookmarks', data.bookmarks) }
        case t.lastK:
          return { body: jsonScript('kymono.lastk', data.lastK) + anticsrf }
        case t.friendsSubmissions:
          return { body: jsonScript('kymono.friendsSubmissions', data.submissions) }
        case t.mail:
          return { body: mailPage(data.mail, req.form, data.listingAmount) + anticsrf }
      }
      return { status: 404 }
    }

    // Showing the mail node marks all mail to the user read and resets the count
    if (method === 'GET' && path === `/id/${config.mailNodeId}/${t.mail}`) {
      for (const mail of data.mail) {
        if (mail.mail_to === TEST_USER_ID) mail.mail_read = 'yes'
      }
      data.mailCount = 0
      return { body: mailPage(data.mail, req.form, data.listingAmount) + anticsrf }
    }

    const nodeMatch = path.match(/^\/id\/(\d+)(?:\/(\d*))?$/)
    if (nodeMatch) {
      const node = data.nodes[nodeMatch[1]]
      if (nodeMatch[2] === t.k && nodeMatch[1] === config.kNodeId) {
        return { body: siteKPage(data.k, req.form, data.listingAmount) + anticsrf }
      }
      if (nodeMatch[2] === t.search && nodeMatch[1] === config.searchNodeId) {
        return { body: searchPage(data.searchable, req.form, data.listingAmount) }
      }
      if (nodeMatch[2] === t.k) {
        if (!node) return { body: NO_PERMISSION_PAGE }
        const lists = data.nodeK[nodeMatch[1]] ?? {}
        return { body: nodeKPage(node, lists, req.form, data.listingAmount) + anticsrf }
      }
      if (method === 'POST' && req.form.template_event === 'filter_by') {
        if (!node) return { body: NO_PERMISSION_PAGE }
        const children = filterChildren(node.children, req.form)
        return { body: nodePage(node, children, req.form) + replyTimes(req) }
      }
      if (method === 'POST' && nodeMatch[2] === t.node && !req.form.event) {
        if (!node) return { body: NO_PERMISSION_PAGE }
        return { body: nodePage(node, node.children, req.form) + replyTimes(req) }
      }
      if (method === 'POST') {
        // Configuring a node is stored, so that reading it back shows the change.
        if (node) configureNode(node.node, req.form)
        // Every write (comment, K, book/unbook, mail) answers with a redirect by default.
        return { type: 'opaqueredirect' }
      }
      if (!node) return { body: NO_PERMISSION_PAGE }
      if (nodeMatch[2] === t.configure) {
        return { body: jsonScript('kymono.configure', configurePage(node.node)) }
      }
      if (nodeMatch[2] === t.stats) {
        const visitors = data.visitors[nodeMatch[1]] ?? []
        return { body: jsonScript('kymono.stats', statsPage(node, visitors)) }
      }
      return { body: nodePage(node, node.children, req.form) + replyTimes(req) }
    }

    return { status: 404 }
  }

  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const form: Record<string, string> = {}
    if (init?.body instanceof FormData) {
      init.body.forEach((value, key) => {
        form[key] = String(value)
      })
    }
    const req: RecordedRequest = {
      method: (init?.method ?? 'GET').toUpperCase(),
      path: url.pathname,
      form,
      query: Object.fromEntries(url.searchParams),
    }
    requests.push(req)

    for (const { path, handler } of overrides) {
      const matches = typeof path === 'string' ? path === req.path : path.test(req.path)
      if (!matches) continue
      const result = await handler(req)
      if (result) return toResponse(result)
    }
    return toResponse(defaultResponse(req))
  })
  globalThis.fetch = fetchMock as unknown as typeof fetch

  const select = (method: string) => (path?: string) =>
    requests.filter((r) => r.method === method && (path === undefined || r.path === path))

  return {
    data,
    requests,
    gets: select('GET'),
    posts: select('POST'),
    on: (path, handler) => {
      // Latest registration wins.
      overrides.unshift({ path, handler })
    },
    fetch: fetchMock,
  }
}
