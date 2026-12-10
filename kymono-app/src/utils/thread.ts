import type { NodeComment } from '@/types'

/** The server reports depth as the node vector length: 8 characters per level. */
const DEPTH_PER_LEVEL = 8

/**
 * How many levels below the top of a node's thread a comment is: 0 for an answer to the
 * node itself. For where the comments around it do not tell, as among the matches of a filter.
 */
export function levelUnder(comment: NodeComment, nodeDepth: number): number {
  return Math.max(0, Math.floor((comment.depth - nodeDepth) / DEPTH_PER_LEVEL) - 1)
}

export type CollapseState = 'body' | 'subtree'

export interface ThreadRow {
  comment: NodeComment
  /** Nesting relative to the shallowest comment in the thread. */
  level: number
  /** Previous sibling, or the comment directly above when there is none. */
  prevId: string | null
  /** Next sibling. */
  nextId: string | null
  /** Descendants hidden because this comment's subtree is collapsed. */
  hiddenCount: number
}

export interface ThreadLayout {
  rows: ThreadRow[]
  /** Top-level threads not shown yet (progressive display). */
  remainingBatches: number
  /** Number of comments the next batch would add. */
  nextBatchSize: number
}

/**
 * Turn the flat, depth-first comment list into the rows to render.
 *
 * @param collapsed    per-comment collapse state
 * @param visibleBatches how many top-level threads to show, or null for all of them
 */
export function layoutThread(
  comments: NodeComment[],
  collapsed: ReadonlyMap<string, CollapseState>,
  visibleBatches: number | null
): ThreadLayout {
  if (comments.length === 0) return { rows: [], remainingBatches: 0, nextBatchSize: 0 }

  const minDepth = comments.reduce((min, c) => Math.min(min, c.depth), comments[0].depth)

  // Progressive display: cut the list at the start of the first hidden top-level thread
  let end = comments.length
  let remainingBatches = 0
  let nextBatchSize = 0
  if (visibleBatches !== null) {
    const topLevel: number[] = []
    comments.forEach((c, i) => {
      if (c.depth === minDepth) topLevel.push(i)
    })
    if (visibleBatches < topLevel.length) {
      end = topLevel[visibleBatches]
      remainingBatches = topLevel.length - visibleBatches
      nextBatchSize = (topLevel[visibleBatches + 1] ?? comments.length) - end
    }
  }

  const rows: ThreadRow[] = []
  // Open ancestors of the current position: for each depth, the latest row per parent.
  const open: { depth: number; lastByParent: Map<string, ThreadRow> }[] = []
  let collapsedRoot: ThreadRow | null = null

  for (let i = 0; i < end; i++) {
    const comment = comments[i]

    if (collapsedRoot && comment.depth > collapsedRoot.comment.depth) {
      collapsedRoot.hiddenCount++
      continue
    }

    const row: ThreadRow = {
      comment,
      level: Math.floor((comment.depth - minDepth) / DEPTH_PER_LEVEL),
      prevId: rows.length > 0 ? rows[rows.length - 1].comment.id : null,
      nextId: null,
      hiddenCount: 0,
    }
    collapsedRoot = collapsed.get(comment.id) === 'subtree' ? row : null

    // Anything deeper than this comment belongs to a subtree that has ended
    while (open.length > 0 && open[open.length - 1].depth > comment.depth) open.pop()
    let siblings = open[open.length - 1]
    if (!siblings || siblings.depth !== comment.depth) {
      siblings = { depth: comment.depth, lastByParent: new Map() }
      open.push(siblings)
    }
    const previousSibling = siblings.lastByParent.get(comment.parentId)
    if (previousSibling) {
      previousSibling.nextId = comment.id
      row.prevId = previousSibling.comment.id
    }
    siblings.lastByParent.set(comment.parentId, row)

    rows.push(row)
  }

  return { rows, remainingBatches, nextBatchSize }
}
