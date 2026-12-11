// Builders for raw server payloads (the JSON the Smarty templates emit).
// Every builder takes overrides so a test only spells out what it cares about.
import type {
  RawBookmarkCategory,
  RawChild,
  RawFriendSubmission,
  RawKItem,
  RawLastKItem,
  RawMailMessage,
  RawNode,
  RawNodeResponse,
  RawPeopleItem,
  RawReply,
  RawVisitor,
  RawSearchResult,
} from '@/utils/parse'

export const TEST_USER_ID = '1000'
export const TEST_ANTICSRF = 'test-anticsrf'

export function rawNode(overrides: Partial<RawNode> = {}): RawNode {
  return {
    node_id: '500',
    node_name: 'Test node',
    node_content: 'node content',
    node_parent: '400',
    node_parent_name: 'Parent node',
    node_creator: '2000',
    owner: 'author',
    template_id: '3',
    node_created: '2026-03-01 10:00:00',
    node_updated: null,
    k: '0',
    node_children_count: '0',
    ancestors: [],
    nl2br: '0',
    last_visit: '2026-03-05 10:00:00',
    ...overrides,
  }
}

/** depth is the node_vector length: one level = 8 characters. */
export function rawChild(overrides: Partial<RawChild> = {}): RawChild {
  return {
    node_id: '501',
    node_parent: '500',
    node_name: 'comment',
    node_content: 'comment content',
    node_creator: '2001',
    login: 'commenter',
    template_id: '4',
    node_created: '2026-03-02 10:00:00',
    node_updated: null,
    k: '0',
    node_children_count: '0',
    depth: 8,
    orphan: 0,
    nl2br: '0',
    ...overrides,
  }
}

export function nodeResponse(
  node: Partial<RawNode> = {},
  children: Partial<RawChild>[] = [],
  overrides: Partial<Omit<RawNodeResponse, 'node' | 'children'>> = {}
): RawNodeResponse {
  const parent = rawNode(node)
  return {
    node: parent,
    canWrite: true,
    anticsrf: TEST_ANTICSRF,
    listing_amount: 23,
    offset: 0,
    node_views: 1,
    children: children.map((c, i) =>
      rawChild({
        node_id: String(Number(parent.node_id) + 1 + i),
        node_parent: parent.node_id,
        ...c,
      })
    ),
    ...overrides,
  }
}

export function rawKItem(overrides: Partial<RawKItem> = {}): RawKItem {
  return {
    node_id: '600',
    node_name: 'k item',
    node_content: 'k content',
    node_parent: '400',
    parent_name: 'Parent node',
    node_creator: '2000',
    creator: 'author',
    template_id: '4',
    node_created: '2026-03-01 10:00:00',
    node_updated: null,
    k: '3',
    node_children_count: '0',
    nl2br: '0',
    ...overrides,
  }
}

/** n distinct K items with ids 601.. and names "k item 1".. */
export function rawKItems(n: number): RawKItem[] {
  return Array.from({ length: n }, (_, i) =>
    rawKItem({ node_id: String(601 + i), node_name: `k item ${i + 1}` })
  )
}

export function rawSearchResult(overrides: Partial<RawSearchResult> = {}): RawSearchResult {
  return {
    node_id: '800',
    node_name: 'found node',
    node_content: 'found content',
    node_creator: '2000',
    node_creator_name: 'author',
    node_created: '2026-03-01 10:00:00',
    node_updated: null,
    node_children_count: '0',
    k: '0',
    nl2br: '1',
    ...overrides,
  }
}

export function rawLastKItem(overrides: Partial<RawLastKItem> = {}): RawLastKItem {
  return {
    node_id: '700',
    node_name: 'fresh k item',
    node_content: 'fresh content',
    node_parent: '400',
    node_parent_name: 'Parent node',
    node_creator: '2000',
    node_creator_name: 'author',
    count: '2',
    ...overrides,
  }
}

export function rawReply(overrides: Partial<RawReply> = {}): RawReply {
  return {
    node_id: '800',
    node_name: 'reply',
    node_parent: '500',
    parent_name: 'My submission',
    node_creator: '2001',
    login: 'replier',
    node_content: 'reply text',
    node_created: '2026-03-08 10:00:00',
    ...overrides,
  }
}

export function rawSubmission(overrides: Partial<RawFriendSubmission> = {}): RawFriendSubmission {
  return {
    node_id: '900',
    node_name: 'submission',
    node_parent: '400',
    parent_name: 'Parent node',
    node_creator: '2000',
    login: 'author',
    node_content: 'submission text',
    node_created: '2026-03-08 10:00:00',
    k: 0,
    ...overrides,
  }
}

export function rawMail(overrides: Partial<RawMailMessage> = {}): RawMailMessage {
  return {
    mail_id: '1',
    mail_from: '2000',
    mail_from_name: 'author',
    mail_to: TEST_USER_ID,
    mail_to_name: 'me',
    mail_text: 'hello',
    mail_timestamp: '2026-03-07 14:30:00',
    mail_read: 'yes',
    ...overrides,
  }
}

export function rawPerson(overrides: Partial<RawPeopleItem> = {}): RawPeopleItem {
  return {
    id: '400',
    name: 'Parent node',
    userId: '2000',
    login: 'author',
    friend: false,
    ...overrides,
  }
}

export function rawBookmarkCategory(
  overrides: Partial<RawBookmarkCategory> = {}
): RawBookmarkCategory {
  return {
    id: '300',
    name: 'Category',
    unread: 0,
    children: [
      {
        id: '500',
        name: 'Test node',
        unread: 0,
        hasDescendants: false,
        lastVisit: '2026-03-05 10:00:00',
      },
    ],
    ...overrides,
  }
}

/** A user in a node's stats (templates/stats.*.tpl), as the server lists them. */
export function rawVisitor(overrides: Partial<RawVisitor> = {}): RawVisitor {
  return {
    userId: '2000',
    login: 'visitor',
    lastVisit: '2026-03-05 10:00:00',
    visits: '1',
    unread: '0',
    booked: false,
    givenK: false,
    permission: '',
    ...overrides,
  }
}
