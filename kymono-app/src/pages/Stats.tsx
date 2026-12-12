import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { NodeStats, NodeVisitor } from '@/types'
import { CONFIG_PATHS, TIME_RANGES } from '@/config'
import { useConfigValue, useCurrentNode, useFriends, useUser } from '@/contexts'
import { fetchNodeStats, formatDate, minutesSince } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { BookmarkIcon } from '@/components/BookmarkIcon'
import { LevelIcon } from '@/components/LevelIcon'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

type SortKey = 'lastVisit' | 'visits' | 'unread' | 'login'

interface Sort {
  key: SortKey
  /** Largest (or latest, or last in the alphabet) first */
  desc: boolean
}

const SORTS: { key: SortKey; label: string; desc: boolean }[] = [
  { key: 'lastVisit', label: 'last visit', desc: true },
  { key: 'visits', label: 'visits', desc: true },
  { key: 'unread', label: 'new', desc: true },
  { key: 'login', label: 'name', desc: false },
]

const DEFAULT_SORT: Sort = { key: 'lastVisit', desc: true }

type FlagFilter = 'friends' | 'booked' | 'givenK' | 'access'

const FLAG_FILTERS: { key: FlagFilter; label: string }[] = [
  { key: 'friends', label: 'friends' },
  { key: 'booked', label: 'booked' },
  { key: 'givenK', label: 'gave K' },
  // Everybody with a role in the node, as the site's commanders list has them
  { key: 'access', label: 'access' },
]

/** The whole list can be thousands of users: it is shown a part at a time */
const PAGE_SIZE = 100

const time = (date: Date | null) => date?.getTime() ?? -Infinity

/** Each says how much larger (later, further in the alphabet) `a` is than `b` */
const compareBy: Record<SortKey, (a: NodeVisitor, b: NodeVisitor) => number> = {
  lastVisit: (a, b) => time(a.lastVisit) - time(b.lastVisit),
  visits: (a, b) => a.visits - b.visits,
  unread: (a, b) => a.unread - b.unread,
  login: (a, b) => a.login.localeCompare(b.login, 'sk', { sensitivity: 'base' }),
}

function sortVisitors(visitors: NodeVisitor[], sort: Sort): NodeVisitor[] {
  const primary = compareBy[sort.key]
  const sign = sort.desc ? -1 : 1
  return [...visitors].sort(
    (a, b) =>
      sign * primary(a, b) ||
      // Equal ones: the latest visit first, then by name
      compareBy.lastVisit(b, a) ||
      compareBy.login(a, b)
  )
}

/** Roles from the most powerful down; one the app does not know comes after them all */
const LEVELS = ['master', 'op', 'access', 'silence', 'ban']
const levelRank = (v: NodeVisitor) => {
  if (!v.permission) return LEVELS.length + 1
  const rank = LEVELS.indexOf(v.permission)
  return rank < 0 ? LEVELS.length : rank
}

function sortByLevel(visitors: NodeVisitor[]): NodeVisitor[] {
  return [...visitors].sort(
    (a, b) => levelRank(a) - levelRank(b) || compareBy.lastVisit(b, a) || compareBy.login(a, b)
  )
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function Stats() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { userId } = useUser()
  const { isFriend } = useFriends()
  const { setCurrentNode } = useCurrentNode()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [stats, setStats] = useState<NodeStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useHistoryState('stats.text', '')
  const [sort, setSort] = useHistoryState<Sort>('stats.sort', DEFAULT_SORT)
  const [flags, setFlags] = useHistoryState<FlagFilter[]>('stats.flags', [])
  // Turning the access filter on lists by role, until a sort is chosen
  const [byLevel, setByLevel] = useHistoryState('stats.byLevel', false)
  // Index into TIME_RANGES; the last one is ALL
  const [rangeIndex, setRangeIndex] = useHistoryState('stats.range', TIME_RANGES.length - 1)
  const [shown, setShown] = useHistoryState('stats.shown', PAGE_SIZE)
  // Identifies the latest load, so that an answer for an earlier one is ignored
  const loadIdRef = useRef(0)

  useTitle(stats ? `Stats: ${stats.node.name}` : 'Stats')

  const loadData = useCallback(
    async (quiet = false) => {
      const loadId = ++loadIdRef.current
      if (!nodeId) return
      if (!quiet) {
        setStats(null)
        setLoading(true)
      }
      setError(null)
      try {
        const data = await fetchNodeStats(nodeId)
        if (loadId !== loadIdRef.current) return
        setStats(data)
        // The side panel shows the node whose stats these are
        setCurrentNode(data.node)
      } catch (err) {
        if (loadId !== loadIdRef.current) return
        console.error('Failed to load node stats:', err)
        setError(err instanceof Error ? err.message : 'Failed to load stats')
      } finally {
        if (loadId === loadIdRef.current) setLoading(false)
      }
    },
    [nodeId, setCurrentNode]
  )

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => () => setCurrentNode(null), [setCurrentNode])

  usePullToRefresh(() => loadData(true))

  const range = TIME_RANGES[rangeIndex] ?? TIME_RANGES[TIME_RANGES.length - 1]

  const visible = useMemo(() => {
    if (!stats) return []
    const needle = text.trim().toLowerCase()
    const matches = stats.visitors.filter(
      (v) =>
        // Part of the login, or the start of the user id
        (!needle || v.login.toLowerCase().includes(needle) || v.userId.startsWith(needle)) &&
        (range.minutes === 0 || minutesSince(v.lastVisit) <= range.minutes) &&
        (!flags.includes('friends') || isFriend(v.userId)) &&
        (!flags.includes('booked') || v.booked) &&
        (!flags.includes('givenK') || v.givenK) &&
        (!flags.includes('access') || v.permission !== '')
    )
    return byLevel ? sortByLevel(matches) : sortVisitors(matches, sort)
  }, [stats, text, range.minutes, flags, isFriend, sort, byLevel])

  const remaining = Math.max(visible.length - shown, 0)
  const showMore = useCallback(() => setShown((n) => n + PAGE_SIZE), [setShown])

  useProgressiveReveal({ enabled: !loading && remaining > 0, revealed: shown, onReveal: showMore })

  // Any change to what is listed starts again from the top of the list
  const narrow =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setShown(PAGE_SIZE)
    }

  // A second click on the sort in use turns it round; one that is not in use starts its own way
  const chooseSort = (key: SortKey, defaultDesc: boolean) => {
    const inUse = !byLevel && sort.key === key
    setByLevel(false)
    narrow(setSort)(inUse ? { key, desc: !sort.desc } : { key, desc: defaultDesc })
  }

  const toggleFlag = (flag: FlagFilter) => {
    const on = !flags.includes(flag)
    if (flag === 'access') setByLevel(on)
    narrow(setFlags)(on ? [...flags, flag] : flags.filter((f) => f !== flag))
  }

  if (loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (error || !stats) {
    return (
      <div className="error-container">
        <p className="error-message">{error ?? 'Node not found'}</p>
        <button className="btn-outline" onClick={() => loadData()}>
          Retry
        </button>
      </div>
    )
  }

  const { visitors, node } = stats
  const totalVisits = visitors.reduce((sum, v) => sum + v.visits, 0)
  const countOf = (test: (v: NodeVisitor) => boolean) => visitors.filter(test).length

  return (
    <div className="stats-view">
      <div className="stats-header">
        <h1 className="stats-title">
          <NodeLink id={node.id} className="node-link">
            {node.name || `node ${node.id}`}
          </NodeLink>
        </h1>
        <div className="stats-summary">
          {[
            plural(visitors.length, 'user', 'users'),
            plural(totalVisits, 'visit', 'visits'),
            `${countOf((v) => v.booked)} booked`,
            `${countOf((v) => v.givenK)} gave K`,
          ].join(' · ')}
        </div>
      </div>

      <input
        type="search"
        className="filter-field"
        placeholder="Filter users"
        aria-label="Filter users"
        value={text}
        onChange={(e) => narrow(setText)(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
      />

      <div className="k-tabs stats-sort" role="group" aria-label="Sort by">
        {SORTS.map(({ key, label, desc }, i) => {
          const active = !byLevel && sort.key === key
          return (
            <Fragment key={key}>
              {i > 0 && <span className="k-tab-sep">|</span>}
              <button
                className={`k-tab${active ? ' k-tab-active' : ''}`}
                aria-pressed={active}
                onClick={() => chooseSort(key, desc)}
              >
                {label}
                {active && (
                  <span
                    className="stats-sort-dir"
                    aria-label={sort.desc ? 'descending' : 'ascending'}
                  >
                    {sort.desc ? '↓' : '↑'}
                  </span>
                )}
              </button>
            </Fragment>
          )
        })}
      </div>

      <div className="filter-menu stats-filters">
        {FLAG_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            className={`btn-outline${flags.includes(key) ? ' active' : ''}`}
            aria-pressed={flags.includes(key)}
            onClick={() => toggleFlag(key)}
          >
            {label}
          </button>
        ))}
        {/* Label and button stay together when the row wraps */}
        <span className="stats-range">
          <span className="stats-range-label">visited in</span>
          <button
            className="btn-outline"
            aria-label={`visited in ${range.label}`}
            onClick={() => narrow(setRangeIndex)((rangeIndex + 1) % TIME_RANGES.length)}
          >
            {range.label}
          </button>
        </span>
      </div>

      {visible.length < visitors.length && (
        <div className="stats-count">
          {visible.length} of {plural(visitors.length, 'user', 'users')}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-text">
            {visitors.length === 0 ? 'Nobody has been here' : 'Nobody matches'}
          </p>
        </div>
      ) : (
        <ul className="stats-list">
          {visible.slice(0, shown).map((v) => {
            const who = v.userId === userId ? ' is-self' : isFriend(v.userId) ? ' is-friend' : ''
            return (
              <li
                key={v.userId}
                className={`stats-row list-row${v.permission ? ` level-${v.permission}` : ''}`}
              >
                <NodeLink id={v.userId} className="stats-avatar-link" tabIndex={-1} aria-hidden>
                  <NodeImage src={v.imageUrl} className="stats-avatar" loading="lazy" />
                </NodeLink>
                <NodeLink id={v.userId} className={`stats-login comment-author${who}`}>
                  {v.login || v.userId}
                </NodeLink>
                <span className="stats-badges">
                  {v.permission && (
                    <span className="stats-permission">
                      <LevelIcon level={v.permission} />
                    </span>
                  )}
                  {v.booked && (
                    <span className="stats-booked">
                      <BookmarkIcon label="booked" />
                    </span>
                  )}
                  {v.unread > 0 && (
                    <span className="stats-unread" title="New since their last visit">
                      {v.unread} new
                    </span>
                  )}
                </span>
                {/* A column of its own, so that the K marks line up */}
                <span className="stats-k" title={v.givenK ? 'Gave K' : undefined}>
                  {v.givenK && <span className="karma-value">K</span>}
                </span>
                <span className="stats-visits" title={plural(v.visits, 'visit', 'visits')}>
                  {v.visits}×
                </span>
                <span
                  className="stats-last-visit"
                  title={v.lastVisit ? formatDate(v.lastVisit) : undefined}
                >
                  {v.lastVisit ? (
                    <Timestamp
                      createdAt={v.lastVisit}
                      updatedAt={null}
                      fullTimestamps={fullTimestamps}
                    />
                  ) : (
                    '—'
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {remaining > 0 && (
        <button className="btn btn-show-more" onClick={showMore}>
          display next ({remaining} remaining)
        </button>
      )}
    </div>
  )
}
