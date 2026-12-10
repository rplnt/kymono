import type { NodeComment } from '@/types'
import { layoutThread, levelUnder } from './thread'

// Depth is the node vector length: 8 characters per level
const c = (id: string, level: number, parentId = 'root'): NodeComment =>
  ({ id, parentId, depth: 8 + level * 8 }) as NodeComment

//  a
//    a1
//      a1x
//    a2
//  b
//  c
//    c1
const thread = [
  c('a', 0),
  c('a1', 1, 'a'),
  c('a1x', 2, 'a1'),
  c('a2', 1, 'a'),
  c('b', 0),
  c('c', 0),
  c('c1', 1, 'c'),
]

const none = new Map<string, 'body' | 'subtree'>()
const row = (layout: ReturnType<typeof layoutThread>, id: string) =>
  layout.rows.find((r) => r.comment.id === id)!

describe('layoutThread', () => {
  it('returns nothing for an empty thread', () => {
    expect(layoutThread([], none, null)).toEqual({
      rows: [],
      remainingBatches: 0,
      nextBatchSize: 0,
    })
  })

  it('assigns levels relative to the shallowest comment', () => {
    const layout = layoutThread(thread, none, null)
    expect(layout.rows.map((r) => [r.comment.id, r.level])).toEqual([
      ['a', 0],
      ['a1', 1],
      ['a1x', 2],
      ['a2', 1],
      ['b', 0],
      ['c', 0],
      ['c1', 1],
    ])
  })

  it('links next to the following sibling, skipping its own subtree', () => {
    const layout = layoutThread(thread, none, null)
    expect(row(layout, 'a').nextId).toBe('b')
    expect(row(layout, 'a1').nextId).toBe('a2')
    expect(row(layout, 'b').nextId).toBe('c')
  })

  it('has no next on the last sibling', () => {
    const layout = layoutThread(thread, none, null)
    expect(row(layout, 'a2').nextId).toBeNull()
    expect(row(layout, 'c').nextId).toBeNull()
    expect(row(layout, 'a1x').nextId).toBeNull()
  })

  it('links prev to the previous sibling, or to the comment above for a first child', () => {
    const layout = layoutThread(thread, none, null)
    expect(row(layout, 'b').prevId).toBe('a')
    expect(row(layout, 'a2').prevId).toBe('a1')
    expect(row(layout, 'a1').prevId).toBe('a') // first child: up to the parent
    expect(row(layout, 'a').prevId).toBeNull()
  })

  it('does not treat comments at the same depth under different parents as siblings', () => {
    const layout = layoutThread(
      [c('a', 0), c('a1', 1, 'a'), c('b', 0), c('b1', 1, 'b')],
      none,
      null
    )
    expect(row(layout, 'a1').nextId).toBeNull()
    expect(row(layout, 'b1').prevId).toBe('b')
  })

  it('hides the descendants of a subtree-collapsed comment and counts them', () => {
    const layout = layoutThread(thread, new Map([['a', 'subtree']]), null)
    expect(layout.rows.map((r) => r.comment.id)).toEqual(['a', 'b', 'c', 'c1'])
    expect(row(layout, 'a').hiddenCount).toBe(3)
    expect(row(layout, 'b').hiddenCount).toBe(0)
  })

  it('keeps descendants visible when only the body is collapsed', () => {
    const layout = layoutThread(thread, new Map([['a', 'body']]), null)
    expect(layout.rows).toHaveLength(7)
  })

  it('shows whole top-level threads up to the batch limit', () => {
    const layout = layoutThread(thread, none, 1)
    expect(layout.rows.map((r) => r.comment.id)).toEqual(['a', 'a1', 'a1x', 'a2'])
    expect(layout.remainingBatches).toBe(2)
    expect(layout.nextBatchSize).toBe(1) // "b" alone
  })

  it('reports the size of the last batch and nothing remaining after it', () => {
    expect(layoutThread(thread, none, 2)).toMatchObject({ remainingBatches: 1, nextBatchSize: 2 })
    expect(layoutThread(thread, none, 3)).toMatchObject({ remainingBatches: 0, nextBatchSize: 0 })
    expect(layoutThread(thread, none, 99).rows).toHaveLength(7)
  })
})

describe('levelUnder', () => {
  it('is 0 for an answer to the node and one more with each level below', () => {
    expect(levelUnder(c('a', 0), 0)).toBe(0)
    expect(levelUnder(c('a1', 1), 0)).toBe(1)
    expect(levelUnder(c('deep', 6), 0)).toBe(6)
  })

  it('counts from the depth of the node', () => {
    // A node four levels into the site: its own answers have a depth of 40
    expect(levelUnder({ depth: 40 } as NodeComment, 32)).toBe(0)
    expect(levelUnder({ depth: 56 } as NodeComment, 32)).toBe(2)
  })

  it('is never below 0, whatever depth is reported', () => {
    expect(levelUnder({ depth: 0 } as NodeComment, 32)).toBe(0)
  })
})
