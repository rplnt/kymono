import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SearchOrder } from '@/types'
import { CONFIG_PATHS } from '@/config'
import { useConfigValue, useFriends, useUser } from '@/contexts'
import { fetchSearch } from '@/utils'
import { splitMatches } from '@/utils/highlight'
import { useTitle } from '@/utils/useTitle'
import { PageTitle } from '@/components/PageTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { joinPages } from '@/utils/paging'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import {
  FIRST_ORDER,
  ORDER_LABELS,
  RESULT_SORTS,
  RESULT_SORT_LABELS,
  SEARCH_ORDERS,
  TERM_ORDER_LABELS,
  dropResults,
  filterResults,
  forgetSearch,
  hasMore,
  loadRecentSearches,
  mixResults,
  needsFetch,
  newSearchId,
  parseResultFilter,
  queryWords,
  rememberSearch,
  sameQuery,
  snippet,
  sortResults,
} from '@/utils/searchTerms'
import type { MixedResult, RecentSearch, ResultSort, SearchTerm } from '@/utils/searchTerms'
import { NodeLink } from '@/components/NodeLink'
import { StickyBar, StickyBarSections } from '@/components/StickyBar'
import { scrollToTop } from '@/utils/scroll'
import { Timestamp } from '@/components/Timestamp'

const fetchKey = (term: SearchTerm) => `${term.id}\n${term.order}`

/** A term as it is named: its words, and its order unless it is the default one */
const termName = (query: string, order: SearchOrder) =>
  TERM_ORDER_LABELS[order] ? `“${query}” ${TERM_ORDER_LABELS[order]}` : `“${query}”`

/**
 * A text with the words the filter asks for marked, and in the rest the words searched for
 * pointed out, as two different things.
 */
function Highlighted({
  text,
  filterWords,
  searchWords,
}: {
  text: string
  filterWords: string[]
  searchWords: string[]
}) {
  const hits = (part: string, key: number): ReactNode =>
    splitMatches(part, searchWords).map((p, i) =>
      p.match ? (
        <span key={`${key}-${i}`} className="search-hit">
          {p.text}
        </span>
      ) : (
        <Fragment key={`${key}-${i}`}>{p.text}</Fragment>
      )
    )
  return (
    <>
      {splitMatches(text, filterWords).map((part, i) =>
        part.match ? <mark key={i}>{part.text}</mark> : hits(part.text, i)
      )}
    </>
  )
}

/** One tick per term, in the order of the terms, lit for each term that found the result */
function Ticks({ result, terms }: { result: MixedResult; terms: SearchTerm[] }) {
  const found = result.termIndexes.map((i) => terms[i].query)
  const label = `found by ${found.length} of ${terms.length}: ${found.join(', ')}`
  return (
    <span className="search-ticks" role="img" aria-label={label} title={label}>
      {terms.map((term, i) => (
        <span
          key={term.id}
          className={`search-tick${result.termIndexes.includes(i) ? ' on' : ''}`}
        />
      ))}
    </span>
  )
}

interface ResultRowProps {
  result: MixedResult
  /** All the terms: with more than one, the row has a tick for each */
  terms: SearchTerm[]
  /** The class that sets the author apart: the reader, or a friend */
  who: string
  filterWords: string[]
  searchWords: string[]
  fullTimestamps: boolean
}

/**
 * One result. Finding the part of its content to show reads all of the content, so a row is
 * made again only when what it shows changes, not with every letter typed into the search.
 */
const ResultRow = memo(function ResultRow({
  result,
  terms,
  who,
  filterWords,
  searchWords,
  fullTimestamps,
}: ResultRowProps) {
  const part = snippet(result.text, filterWords.length > 0 ? filterWords : searchWords)
  return (
    <li className="search-result">
      <div className="search-result-head">
        <div className="search-result-line">
          <NodeLink id={result.id} className="comment-title search-result-title">
            <Highlighted
              text={result.name || `node ${result.id}`}
              filterWords={filterWords}
              searchWords={searchWords}
            />
          </NodeLink>
          {result.karma > 0 && <span className="karma-value search-result-k">{result.karma}K</span>}
          {/* Last in the line, so that the ticks of all the rows line up at the right */}
          {terms.length > 1 && <Ticks result={result} terms={terms} />}
        </div>
        <div className="search-result-meta">
          <NodeLink id={result.creatorId} className={`comment-author${who}`}>
            {result.owner || result.creatorId}
          </NodeLink>
          <Timestamp
            createdAt={result.createdAt}
            updatedAt={result.updatedAt}
            fullTimestamps={fullTimestamps}
          />
          {result.childrenCount > 0 && (
            <span className="search-result-children">
              {result.childrenCount} {result.childrenCount === 1 ? 'child' : 'children'}
            </span>
          )}
        </div>
      </div>
      {part && (
        <div className="search-result-snippet">
          <div className="search-result-snippet-text">
            <Highlighted text={part} filterWords={filterWords} searchWords={searchWords} />
          </div>
        </div>
      )}
    </li>
  )
})

/**
 * The site's search. Each search is a term; with results shown, another search adds its
 * results to them, each result once. A tap on a term gets the next page of what it finds, as
 * long as there is one, and a term can be taken away (its results go with it). The results are
 * then filtered and sorted here, without asking the server again.
 */
export function Search() {
  const { userId } = useUser()
  const { isFriend } = useFriends()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [terms, setTerms] = useHistoryState<SearchTerm[]>('search.terms', [], dropResults)
  const [order, setOrder] = useHistoryState<SearchOrder>('search.order', FIRST_ORDER)
  const [filter, setFilter] = useHistoryState('search.filter', '')
  const [filterOpen, setFilterOpen] = useHistoryState('search.filterOpen', false)
  const [sort, setSort] = useHistoryState<ResultSort>('search.sort', 'found')
  // Only what every term found (and), instead of what any found (or)
  const [inAllOnly, setInAllOnly] = useHistoryState('search.inAllOnly', false)
  // The recent search these terms are kept as, updated as they change
  const [recentId, setRecentId] = useHistoryState<string | null>('search.recentId', null)
  const [recent, setRecent] = useState<RecentSearch[]>(loadRecentSearches)
  const [typed, setTyped] = useState('')
  const fieldRef = useRef<HTMLInputElement>(null)
  // The terms being asked for, by term and order, so that none is asked for twice at once
  const inFlight = useRef(new Set<string>())
  // The terms whose next page is being asked for, or could not be had
  const [paging, setPaging] = useState<Record<string, 'loading' | 'failed' | undefined>>({})
  const askedEnd = useRef<HTMLDivElement>(null)

  useTitle(terms.length ? `Search: ${terms.map((t) => t.query).join(' + ')}` : 'Search')

  // Ask for every term whose order has not been given yet. An answer for an order the term
  // no longer has, or for a term taken away, is dropped.
  useEffect(() => {
    for (const term of terms) {
      if (!needsFetch(term) || inFlight.current.has(fetchKey(term))) continue
      const key = fetchKey(term)
      const { id, query, order: asked } = term
      inFlight.current.add(key)
      const settle = (change: Partial<SearchTerm>) =>
        setTerms((prev) =>
          prev.map((t) => (t.id === id && t.order === asked ? { ...t, ...change } : t))
        )
      fetchSearch(query, asked)
        .then((page) =>
          settle({
            fetched: { results: page.items, nextOffset: page.nextOffset },
            failed: undefined,
          })
        )
        .catch((err: unknown) => {
          console.error('Search failed:', err)
          settle({
            failed: { message: err instanceof Error ? err.message : 'Search failed' },
          })
        })
        .finally(() => inFlight.current.delete(key))
    }
  }, [terms, setTerms])

  // Asks for every term again; what they found stays shown until the answers come
  usePullToRefresh(() =>
    setTerms((prev) =>
      prev.map((t) => ({
        ...t,
        failed: undefined,
        fetched: t.fetched && { ...t.fetched, stale: true },
      }))
    )
  )

  // The terms as they now are, kept as the recent search; with none left, the search is over
  const changeTerms = (next: SearchTerm[], fresh = false) => {
    setTerms(next)
    if (next.length === 0) {
      setRecentId(null)
      setFilter('')
    } else {
      setRecentId(rememberSearch(fresh ? null : recentId, next))
    }
    setRecent(loadRecentSearches())
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const query = typed.trim()
    if (query.length < 2) return
    setTyped('')
    // The same words in the same order are there already
    if (terms.some((t) => t.order === order && sameQuery(t.query, query))) return
    const term: SearchTerm = { id: newSearchId(), query, order }
    changeTerms([...terms, term], terms.length === 0)
  }

  const loadMore = async (term: SearchTerm) => {
    const { id, query, order: asked, fetched } = term
    if (!fetched || fetched.nextOffset === null || paging[id] === 'loading') return
    const offset = fetched.nextOffset
    const settlePaging = (state?: 'loading' | 'failed') =>
      setPaging((prev) => ({ ...prev, [id]: state }))
    settlePaging('loading')
    try {
      const page = await fetchSearch(query, asked, offset)
      setTerms((prev) =>
        prev.map((t) => {
          // Asked for again from the start meanwhile: this page does not follow what is there
          if (t.id !== id || t.fetched?.nextOffset !== offset || t.fetched.stale) return t
          const results = joinPages(t.fetched.results, page.items)
          // A page with nothing new in it comes from a server that does not page
          const ended = results.length === t.fetched.results.length
          const nextOffset = ended ? null : page.nextOffset
          return { ...t, fetched: { ...t.fetched, results, nextOffset } }
        })
      )
      settlePaging()
    } catch (err) {
      console.error('Failed to load more of a search:', err)
      settlePaging('failed')
    }
  }

  // A failed term is asked for again; one that found more gets the next page of it
  const tapTerm = (term: SearchTerm) => {
    if (term.failed) {
      setTerms(terms.map((t) => (t.id === term.id ? { ...t, failed: undefined } : t)))
    } else {
      loadMore(term)
    }
  }

  const remove = (term: SearchTerm) => {
    changeTerms(terms.filter((t) => t.id !== term.id))
    if (terms.length === 1) fieldRef.current?.focus()
  }

  const clearAll = () => {
    changeTerms([])
    fieldRef.current?.focus()
  }

  const restore = (entry: RecentSearch) => {
    setFilter('')
    setTerms(entry.terms.map(({ query, order }) => ({ id: newSearchId(), query, order })))
    setRecentId(rememberSearch(entry.id, entry.terms))
    setRecent(loadRecentSearches())
  }

  const forget = (entry: RecentSearch) => {
    forgetSearch(entry.id)
    setRecent(loadRecentSearches())
  }

  const mixed = useMemo(() => mixResults(terms), [terms])
  const inAll = useMemo(
    () => (terms.length > 1 ? mixed.filter((r) => r.termIndexes.length === terms.length) : []),
    [mixed, terms.length]
  )
  // With one term, or none found by all, there is nothing to narrow to
  const allOnly = inAllOnly && inAll.length > 0
  const visible = useMemo(
    () => sortResults(filterResults(allOnly ? inAll : mixed, filter), sort),
    [allOnly, inAll, mixed, filter, sort]
  )
  const searchWords = useMemo(() => queryWords(terms), [terms])
  const filterWords = useMemo(() => parseResultFilter(filter).words, [filter])

  const loading = terms.some((t) => needsFetch(t) || paging[t.id] === 'loading')
  const failed = terms.filter((t) => t.failed)
  const unpaged = terms.filter((t) => hasMore(t) && paging[t.id] === 'failed')
  const filtering = filter.trim() !== ''
  const ready = typed.trim().length >= 2

  const recentList = recent.length > 0 && (
    <section className="search-recent" aria-label="Recent searches">
      <h2 className="section-label">Recent searches</h2>
      <ul>
        {recent.map((entry) => {
          const name = entry.terms.map((t) => termName(t.query, t.order)).join(' + ')
          return (
            <li key={entry.id} className="search-recent-row">
              <button className="search-recent-search" onClick={() => restore(entry)}>
                {entry.terms.map((t, i) => (
                  <Fragment key={i}>
                    {i > 0 && <span className="search-recent-plus"> + </span>}
                    {t.query}
                    {TERM_ORDER_LABELS[t.order] && (
                      <span className="search-recent-order"> {TERM_ORDER_LABELS[t.order]}</span>
                    )}
                  </Fragment>
                ))}
              </button>
              <button
                className="toolbar-btn search-recent-forget"
                onClick={() => forget(entry)}
                aria-label={`Forget ${name}`}
              >
                ×
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )

  return (
    <div className="search-view">
      <PageTitle title="Search" backLabel="Close the search" />
      <form className="search-form" onSubmit={submit}>
        <div className="filter-modal-row">
          <input
            ref={fieldRef}
            type="search"
            className="filter-modal-input"
            aria-label="Search for"
            placeholder={terms.length ? 'Add another search' : 'Search kyberia'}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus={terms.length === 0}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          <button type="submit" className="filter-modal-submit" disabled={!ready}>
            {terms.length ? 'add' : 'search'}
          </button>
        </div>
        <div className="k-tabs search-orders" role="group" aria-label="Order">
          {SEARCH_ORDERS.map((o, i) => (
            <Fragment key={o}>
              {i > 0 && <span className="k-tab-sep">|</span>}
              <button
                type="button"
                className={`k-tab${order === o ? ' k-tab-active' : ''}`}
                aria-pressed={order === o}
                onClick={() => setOrder(o)}
              >
                {ORDER_LABELS[o]}
              </button>
            </Fragment>
          ))}
        </div>
      </form>

      {terms.length > 0 && (
        <div className="search-terms">
          <ul className="search-term-list" aria-label="Searches">
            {terms.map((term) => {
              const isFailed = term.failed !== undefined
              const isLoading = needsFetch(term) || paging[term.id] === 'loading'
              const more = hasMore(term)
              const count = term.fetched ? term.fetched.results.length : null
              const orderLabel = TERM_ORDER_LABELS[term.order]
              return (
                <li
                  key={term.id}
                  className={`search-term${isLoading ? ' loading' : ''}${isFailed ? ' failed' : ''}`}
                >
                  <button
                    className="search-term-main"
                    onClick={() => tapTerm(term)}
                    disabled={!isFailed && !more}
                    aria-label={
                      isFailed
                        ? `${termName(term.query, term.order)} failed: try again`
                        : more
                          ? `${termName(term.query, term.order)}, ${count} loaded: load more`
                          : undefined
                    }
                    title={isFailed ? 'Try again' : more ? 'Load more' : undefined}
                  >
                    <span className="search-term-query">{term.query}</span>
                    {orderLabel && <span className="search-term-order">{orderLabel}</span>}
                    <span className="search-term-count">
                      {isFailed ? '!' : count === null ? '…' : more ? `${count}+` : count}
                    </span>
                  </button>
                  <button
                    className="search-term-remove"
                    onClick={() => remove(term)}
                    aria-label={`Remove ${termName(term.query, term.order)}`}
                  >
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
          <button className="toolbar-btn search-clear" onClick={clearAll}>
            clear
          </button>
        </div>
      )}
      <div ref={askedEnd} className="search-asked-end" />
      <StickyBar headerEnd={askedEnd} label="Search">
        <StickyBarSections
          sections={[
            { label: 'search', onClick: scrollToTop },
            ...(terms.length > 0
              ? [
                  {
                    label: terms.map((t) => termName(t.query, t.order)).join(' + '),
                    onClick: scrollToTop,
                  },
                ]
              : []),
          ]}
        />
      </StickyBar>

      {failed.map((term) => (
        <p key={term.id} className="error-message search-error">
          {termName(term.query, term.order)}: {term.failed?.message}
        </p>
      ))}

      {unpaged.map((term) => (
        <p key={term.id} className="error-message search-error">
          {termName(term.query, term.order)}: could not load more, tap it to try again
        </p>
      ))}

      {terms.length === 0 && recentList}

      {terms.length > 0 && mixed.length === 0 && loading && <div className="sp-circle" />}

      {terms.length > 0 && mixed.length === 0 && !loading && failed.length < terms.length && (
        <>
          <div className="empty-state">
            <p className="empty-state-text">Nothing found</p>
          </div>
          {recentList}
        </>
      )}

      {mixed.length > 0 && (
        <>
          <div className="search-count">
            <span className="search-count-text">
              {/* The text filter's count, apart from the set it narrows */}
              {visible.length < (allOnly ? inAll : mixed).length && `${visible.length} shown · `}
              {terms.length > 1 ? (
                // Which set is shown: what any search found, or what all of them found
                <span className="search-sets" role="group" aria-label="Show">
                  <button
                    className={`toolbar-btn search-set${allOnly ? '' : ' active'}`}
                    aria-pressed={!allOnly}
                    onClick={() => setInAllOnly(false)}
                  >
                    {mixed.length} found
                  </button>
                  {' · '}
                  <button
                    className={`toolbar-btn search-set${allOnly ? ' active' : ''}`}
                    aria-pressed={allOnly}
                    disabled={inAll.length === 0}
                    onClick={() => setInAllOnly(true)}
                    title="Found by every search"
                  >
                    {inAll.length} shared
                  </button>
                </span>
              ) : (
                `${mixed.length} found`
              )}
              {loading && ' · searching…'}
            </span>
            <button
              className={`btn-outline${filterOpen || filtering ? ' active' : ''}`}
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen(!filterOpen)}
            >
              filter results{filtering && <span className="search-filter-on"> 1</span>}
            </button>
          </div>

          {filterOpen && (
            <div className="search-filter">
              <input
                type="search"
                className="filter-field"
                placeholder="Filter these results"
                aria-label="Filter results"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              {filtering && (
                <button className="toolbar-btn search-filter-clear" onClick={() => setFilter('')}>
                  clear
                </button>
              )}
            </div>
          )}

          <div className="search-sort" role="group" aria-label="Sort">
            <span className="search-sort-label">sort</span>
            {RESULT_SORTS.map((s) => (
              <button
                key={s}
                className={`k-tab${sort === s ? ' k-tab-active' : ''}`}
                aria-pressed={sort === s}
                onClick={() => setSort(s)}
              >
                {RESULT_SORT_LABELS[s]}
              </button>
            ))}
          </div>

          {/* Which search it was, the + on its count says */}
          {terms.some(hasMore) && (
            <p className="search-capped">+ found more: tap the search above to load it.</p>
          )}

          {visible.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-text">None of the results match the filter</p>
            </div>
          ) : (
            <ul className="search-results">
              {visible.map((result) => (
                <ResultRow
                  key={result.id}
                  result={result}
                  terms={terms}
                  who={
                    result.creatorId === userId
                      ? ' is-self'
                      : isFriend(result.creatorId)
                        ? ' is-friend'
                        : ''
                  }
                  filterWords={filterWords}
                  searchWords={searchWords}
                  fullTimestamps={fullTimestamps}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
