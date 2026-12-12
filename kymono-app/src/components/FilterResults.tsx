import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { NodeComment } from '@/types'
import { MATCH_ORDER_LABELS, narrowWords } from '@/utils/nodeFilter'
import type { FilterQuery, MatchOrder } from '@/utils/nodeFilter'
import { levelUnder } from '@/utils/thread'
import type { CollapseState } from '@/utils/thread'
import { Comment } from '@/components/Comment'

/** What a filter request came back with */
export interface FilterOutcome {
  matches?: NodeComment[]
  error?: string
}

interface FilterResultsProps {
  filter: FilterQuery
  /** Null while the matches are being looked for */
  outcome: FilterOutcome | null
  /** The depth of the node the matches are under, to tell their level in its thread */
  nodeDepth: number
  /** What was typed to narrow the matches down, and the matches that have it */
  narrow: string
  narrowed: NodeComment[]
  onNarrow: (typed: string) => void
  /** The order the matches are in, and a step on to the next one */
  order: MatchOrder
  onChangeOrder: () => void
  /** How many of those to show for now, and how many more a step adds */
  shown: number
  batchSize: number
  onShowMore: () => void
  /** The server has more matches than those loaded */
  hasMore: boolean
  /** Asks for them; shown once all the loaded ones are */
  nextPage: ReactNode
  collapsed: Map<string, CollapseState>
  /** Must be stable between renders, as for a thread */
  onToggleCollapse: (commentId: string, hasChildren: boolean) => void
  onEdit: () => void
  onClear: () => void
  onRetry: () => void
}

/**
 * The comments of a node that match a filter, in place of its thread, under a line that
 * says what was looked for. They come from anywhere in it, so they are not indented, which
 * would make each look like an answer to the one above: a line is between them, and the
 * level of each shows as bars. Those that are loaded are put in another order and narrowed
 * down further here, without asking the server again.
 */
export function FilterResults({
  filter,
  outcome,
  nodeDepth,
  narrow,
  narrowed,
  onNarrow,
  order,
  onChangeOrder,
  shown,
  batchSize,
  onShowMore,
  hasMore,
  nextPage,
  collapsed,
  onToggleCollapse,
  onEdit,
  onClear,
  onRetry,
}: FilterResultsProps) {
  const matches = outcome?.matches
  const visible = matches && narrowed.slice(0, shown)
  const remaining = narrowed.length - shown
  // A name is the whole of what was asked for; a text is worth pointing out where it is,
  // and so are the words the matches were narrowed by
  const highlight = useMemo(() => {
    const terms = [...(filter.kind === 'text' ? [filter.value] : []), ...narrowWords(narrow)]
    return terms.length > 0 ? terms : undefined
  }, [filter, narrow])

  return (
    <>
      <div className="filter-status">
        {matches && (
          <span className="filter-count">
            {narrowWords(narrow).length > 0 && `${narrowed.length} of `}
            {matches.length}
            {hasMore && '+'} found
          </span>
        )}
        <button className="filter-what" onClick={onEdit} title="Change the filter">
          {filter.kind === 'user' ? 'user' : 'title or content'}:{' '}
          <span className="filter-term">“{filter.value}”</span>
        </button>
        {matches && matches.length > 1 && (
          <button
            className="toolbar-btn filter-sort"
            onClick={onChangeOrder}
            title="Change the order"
          >
            sort: <span className="filter-term">{MATCH_ORDER_LABELS[order]}</span>
          </button>
        )}
        <button className="toolbar-btn filter-clear" onClick={onClear}>
          clear
        </button>
        {matches && matches.length > 1 && (
          <input
            type="search"
            className="filter-field filter-narrow"
            placeholder="narrow down"
            aria-label="Narrow down the matches"
            value={narrow}
            onChange={(e) => onNarrow(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        )}
      </div>

      {!outcome && <div className="sp-circle" />}

      {outcome?.error && (
        <div className="error-container">
          <p className="error-message">{outcome.error}</p>
          <button className="btn-outline" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {matches && narrowed.length === 0 && <p className="filter-empty">nothing found</p>}

      {visible && visible.length > 0 && (
        <div className="filter-matches">
          {visible.map((comment, i) => (
            <Comment
              key={comment.id}
              comment={comment}
              level={0}
              threadLevel={levelUnder(comment, nodeDepth)}
              collapsed={collapsed.get(comment.id)}
              onToggleCollapse={onToggleCollapse}
              prevId={visible[i - 1]?.id ?? null}
              nextId={visible[i + 1]?.id ?? null}
              highlight={highlight}
            />
          ))}
        </div>
      )}

      {remaining > 0 && (
        <button className="btn btn-show-more" onClick={onShowMore}>
          display next {Math.min(batchSize, remaining)} ({remaining} remaining)
        </button>
      )}
      {matches && remaining <= 0 && nextPage}
    </>
  )
}
