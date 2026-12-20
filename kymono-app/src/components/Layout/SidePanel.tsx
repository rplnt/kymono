import { Fragment, useEffect, useRef, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useCurrentNode, useUser } from '@/contexts'
import { config } from '@/config'
import { FriendsOnline } from '@/components/FriendsOnline'
import { PeopleList } from '@/components/PeopleList'
import { LatestReplies } from '@/components/LatestReplies'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'
import { fetchRepliesData, fetchPeopleData, toggleBookmark, getRequestCount } from '@/utils'
import type { LatestReply, NodeData, Person } from '@/types'

import { SIDEBAR_LOADED_KEY as LAST_LOADED_KEY } from '@/utils/configStorage'
import { FROM_NODE, isConfigurePath, isNodePath } from '@/utils/nodePath'
import { getImageUrl } from '@/utils/parse'
import { FROM_PAGE } from '@/utils/linkState'
import { ExternalLinkIcon } from '@/components/ExternalLinkIcon'

interface SidePanelProps {
  isOpen: boolean
  onClose: () => void
  onRepliesShown?: () => void
}

const formatNodeDate = (date: Date) =>
  date.toLocaleDateString('sk-SK', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

// Decreasing indent per ancestor level: each step is smaller than the previous one
function getAncestorIndent(index: number): number {
  let indent = 0
  for (let j = 0; j < index; j++) {
    indent += Math.max(Math.round(7 * Math.pow(0.93, j)), 2)
  }
  return indent
}

// The same rule the site applies to its own configure form
const canConfigure = (node: NodeData, userId: string | null) =>
  node.creatorId === userId || node.permission === 'master' || node.permission === 'op'

/** A view of a node that exists only on the site: opens there, in a new tab, and says so by its icon. */
function SiteLink({
  nodeId,
  template,
  children,
}: {
  nodeId: string
  template: string
  children: ReactNode
}) {
  return (
    <a
      href={`${config.externalBase}/id/${nodeId}/${template}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
      <span className="sidebar-external-icon" aria-hidden="true">
        <ExternalLinkIcon size={11} />
      </span>
    </a>
  )
}

/** Line icons for the footer links: drawn here so they look the same on every device. */
function FooterIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="side-panel-link-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const SearchIcon = () => (
  <FooterIcon>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </FooterIcon>
)

const SettingsIcon = () => (
  <FooterIcon>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </FooterIcon>
)

export function SidePanel({ isOpen, onClose, onRepliesShown }: SidePanelProps) {
  const { currentNode, anticsrf } = useCurrentNode()
  const { userId, userName } = useUser()
  const location = useLocation()
  // A node page shows the node's details; every other page shows replies and people
  const isNode = isNodePath(location.pathname)
  const fromNode = location.pathname === `/id/${currentNode?.id}` ? FROM_NODE : undefined
  const showLists = !isNode
  const onSettings = location.pathname === '/settings'
  const [people, setPeople] = useState<Person[]>([])
  const [replies, setReplies] = useState<LatestReply[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastLoadedAt, setLastLoadedAt] = useState<string | null>(() =>
    localStorage.getItem(LAST_LOADED_KEY)
  )
  const [isBookmarked, setIsBookmarked] = useState(false)
  const [bookmarking, setBookmarking] = useState(false)

  const loadSidebar = useCallback(async () => {
    // Replies newer than this are listed as new. Read it before loading: the load
    // itself moves the stored mark forward, and loads may overlap.
    const shownBefore = localStorage.getItem(LAST_LOADED_KEY)
    setLoading(true)
    setError(null)
    try {
      const [repliesData, peopleData] = await Promise.all([fetchRepliesData(), fetchPeopleData()])
      setLastLoadedAt(shownBefore)
      setReplies(repliesData)
      setPeople(peopleData)
      const newest = repliesData.reduce((max, r) => (r.createdAt > max ? r.createdAt : max), '')
      if (newest) {
        localStorage.setItem(LAST_LOADED_KEY, newest)
      }
    } catch (err) {
      console.error('Failed to load sidebar:', err)
      setError('nincsen')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (currentNode) {
      setIsBookmarked(currentNode.bookmarked)
      setBookmarking(false)
    }
  }, [currentNode])

  // Kept in a ref so that a new callback identity does not reload the lists
  const onRepliesShownRef = useRef(onRepliesShown)
  useEffect(() => {
    onRepliesShownRef.current = onRepliesShown
  })

  useEffect(() => {
    if (isOpen && showLists) {
      loadSidebar()
      onRepliesShownRef.current?.()
    }
  }, [isOpen, showLists, loadSidebar])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleToggleBookmark = async () => {
    if (bookmarking || !currentNode) return
    setBookmarking(true)
    try {
      const newState = await toggleBookmark(currentNode.id, isBookmarked, anticsrf)
      setIsBookmarked(newState)
    } catch {
      // user can retry by clicking again
    } finally {
      setBookmarking(false)
    }
  }

  return (
    <>
      {/* Overlay */}
      <div
        className={`side-panel-overlay${isOpen ? ' open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Panel */}
      <aside className={`side-panel${isOpen ? ' open' : ''}`} aria-hidden={!isOpen}>
        <div className="side-panel-content">
          {/* The reader's own node. Its name comes with the host page; an older one lacks it,
              and then the people online (the reader among them) have it. */}
          {showLists && userId && (
            <div className="side-panel-self">
              <NodeLink id={userId} className="friend-name side-panel-self-link" onClick={onClose}>
                <NodeImage src={getImageUrl(userId)} className="friend-icon avatar-img" />
                {userName ?? people.find((p) => p.userId === userId)?.login ?? 'my node'}
              </NodeLink>
            </div>
          )}

          {showLists && loading && replies.length === 0 && (
            <div className="sidebar-loading">loading...</div>
          )}

          {showLists && !loading && error && <div className="sidebar-error">{error}</div>}

          {isNode && currentNode && (
            <div className="side-panel-node">
              {/* Node icon/image */}
              {currentNode.nodeImageUrl && (
                <div className="node-image">
                  <NodeImage src={currentNode.nodeImageUrl} alt={currentNode.name} />
                </div>
              )}

              {/* Node name */}
              <div className="node-name">{currentNode.name}</div>

              {/* Author (by:) */}
              <div className="node-meta">
                <span className="node-meta-label">by:</span>
                <NodeLink id={currentNode.creatorId} className="node-link" onClick={onClose}>
                  {currentNode.owner}
                </NodeLink>
              </div>

              {/* Parent (in:) */}
              {currentNode.parentId && (
                <div className="node-meta">
                  <span className="node-meta-label">in:</span>
                  <NodeLink id={currentNode.parentId} className="node-link" onClick={onClose}>
                    {currentNode.parentName}
                  </NodeLink>
                </div>
              )}

              {/* Created date (at:) */}
              <div className="node-meta">
                <span className="node-meta-label">at:</span>
                <span className="node-meta-value">{formatNodeDate(currentNode.createdAt)}</span>
              </div>

              {/* Edited date (ed:) - always shown when available */}
              {currentNode.updatedAt && (
                <div className="node-meta">
                  <span className="node-meta-label">ed:</span>
                  <span className="node-meta-value">{formatNodeDate(currentNode.updatedAt)}</span>
                </div>
              )}

              {/* Ancestors (cwbe coordinates) */}
              {currentNode.ancestors.length > 0 && (
                <div className="node-ancestors">
                  <div className="node-ancestors-label section-label">coordinates</div>
                  <div className="node-ancestors-list">
                    {currentNode.ancestors.map((ancestor, i) => (
                      <NodeLink
                        key={ancestor.id}
                        id={ancestor.id}
                        className="node-ancestor-link"
                        style={{ marginLeft: `${getAncestorIndent(i)}px` }}
                        title={ancestor.id}
                        onClick={onClose}
                      >
                        <span className="node-ancestor-name text-fade-right">{ancestor.name}</span>
                      </NodeLink>
                    ))}
                  </div>
                </div>
              )}

              {/* Karma */}
              {currentNode.karma > 0 && (
                <div className="node-karma karma-value">
                  <span className="node-karma-value">{currentNode.karma}</span>
                  <span className="node-karma-icon">K</span>
                </div>
              )}

              {/* Visits */}
              {currentNode.views > 0 && (
                <div className="node-visits">{currentNode.views.toLocaleString()} visits</div>
              )}

              {/* Bookmark */}
              <button
                className="btn-outline btn-small sidebar-book-btn"
                onClick={handleToggleBookmark}
                disabled={bookmarking}
              >
                {isBookmarked ? 'unbook' : 'book'}
              </button>

              {canConfigure(currentNode, userId) && !isConfigurePath(location.pathname) && (
                <NavLink
                  to={`/configure/${currentNode.id}`}
                  className="sidebar-configure-link"
                  onClick={onClose}
                >
                  configure
                </NavLink>
              )}

              {/* The node's lists: those not built here yet open on the site, then its stats and K here */}
              <div className="sidebar-links sidebar-node-links">
                {config.nodeLists.map((row) => (
                  <div key={row.links[0].template} className="sidebar-links-row">
                    {row.links.map(({ label, template }, i) => (
                      <Fragment key={template}>
                        {i > 0 && <span className="sidebar-links-sep">|</span>}
                        <SiteLink nodeId={currentNode.id} template={template}>
                          {label}
                        </SiteLink>
                      </Fragment>
                    ))}
                  </div>
                ))}
                <div className="sidebar-links-row">
                  <NavLink to={`/stats/${currentNode.id}`} state={fromNode} onClick={onClose}>
                    stats
                  </NavLink>
                </div>
                {/* K is of the node's subtree, so a node without children has none to list */}
                {currentNode.childrenCount > 0 && (
                  <div className="sidebar-links-row">
                    <NavLink to={`/k/${currentNode.id}`} state={fromNode} onClick={onClose}>
                      K
                    </NavLink>
                  </div>
                )}
              </div>

              {/* And a user's own */}
              {currentNode.isUser && (
                <div className="sidebar-links sidebar-user-links">
                  {config.userLists.map(({ label, template }) => (
                    <div key={template} className="sidebar-links-row">
                      <SiteLink nodeId={currentNode.id} template={template}>
                        {label}
                      </SiteLink>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {showLists && (
            <LatestReplies replies={replies} lastLoadedAt={lastLoadedAt} onNavigate={onClose} />
          )}
          {showLists && <FriendsOnline people={people} onNavigate={onClose} />}
          {showLists && <PeopleList people={people} onNavigate={onClose} />}
        </div>
        <div className="side-panel-footer">
          <NavLink to="/search" state={FROM_PAGE} className="side-panel-link" onClick={onClose}>
            <SearchIcon />
            Search
          </NavLink>
          {/* Already open, they stay one entry, with the way back they had */}
          <NavLink
            to="/settings"
            state={onSettings ? location.state : FROM_PAGE}
            replace={onSettings}
            className="side-panel-link"
            onClick={onClose}
          >
            <SettingsIcon />
            Settings
          </NavLink>
          <div className="side-panel-version">
            {config.version} | {getRequestCount()} req
          </div>
        </div>
      </aside>
    </>
  )
}
