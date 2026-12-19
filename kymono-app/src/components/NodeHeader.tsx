import { useRef } from 'react'
import type { NodeData } from '@/types'
import { useCurrentNode, useConfigValue } from '@/contexts'
import { useContentLinks } from '@/utils/useContentLinks'
import { useGiveK } from '@/utils/useGiveK'
import { config, CONFIG_PATHS } from '@/config'
import { CommentBody, CommentHeader } from '@/components/CommentParts'
import { ExternalLinkIcon } from '@/components/ExternalLinkIcon'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { StickyBar } from '@/components/StickyBar'

interface NodeHeaderProps {
  node: NodeData
  contentCollapsed: boolean
  onToggleContentCollapsed: () => void
  starred: boolean
  onToggleStar: () => void
  onScrollToComments: () => void
  /** Opens the filter of the node's comments; left out where there is nothing to filter */
  onOpenFilter?: () => void
  /** The comments are filtered now */
  filtered?: boolean
}

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

function FilterButton({ onClick, active }: { onClick: () => void; active: boolean }) {
  return (
    <button
      className={`node-filter-btn${active ? ' active' : ''}`}
      onClick={onClick}
      title="Filter comments"
      aria-label="Filter comments"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="11" cy="11" r="7" />
        <line x1="21" y1="21" x2="16.5" y2="16.5" />
      </svg>
    </button>
  )
}

function StarButton({ starred, onClick }: { starred: boolean; onClick: () => void }) {
  return (
    <button
      className={`star-btn${starred ? ' active' : ''}`}
      onClick={onClick}
      title={starred ? 'Unstar' : 'Star'}
    >
      {starred ? '★' : '☆'}
    </button>
  )
}

/** An arrow up, drawn: the ↑ character depends on the font of the device */
function UpIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="20" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  )
}

export function NodeHeader({
  node,
  contentCollapsed,
  onToggleContentCollapsed,
  starred,
  onToggleStar,
  onScrollToComments,
  onOpenFilter,
  filtered = false,
}: NodeHeaderProps) {
  const { anticsrf } = useCurrentNode()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(node.id, anticsrf)
  const handleContentClick = useContentLinks()

  const displayKarma = node.karma + k.given
  const submission = node.templateId === '4'
  // Where the line with the parent and the buttons ends: past it, the sticky bar takes over
  const topLineEnd = useRef<HTMLDivElement>(null)
  const filterButton = onOpenFilter && <FilterButton onClick={onOpenFilter} active={filtered} />
  const starButton = <StarButton starred={starred} onClick={onToggleStar} />

  const externalLink = (
    <a
      href={`${config.externalBase}/id/${node.id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="node-external-link"
      title="Open on kyberia.sk"
      onClick={stopPropagation}
    >
      <ExternalLinkIcon />
    </a>
  )

  const kWrap = (
    <div className="give-k-wrap">
      <GiveKButton given={node.givenK} state={k.state} onGive={k.give} />
    </div>
  )

  return (
    <>
      <div className="node-parent-ref">
        {node.parentId && (
          <>
            <span className="node-parent-in">in </span>
            <NodeLink id={node.parentId} className="node-parent-link">
              {node.parentName || `node ${node.parentId}`}
            </NodeLink>
          </>
        )}
        {filterButton}
        {starButton}
      </div>
      <div ref={topLineEnd} />
      <StickyBar headerEnd={topLineEnd} label="Node">
        <button className="sticky-bar-title" onClick={toTop} title="Back to the top">
          <UpIcon />
          {submission ? (
            <span>{node.name || `node ${node.id}`}</span>
          ) : (
            <span dangerouslySetInnerHTML={{ __html: node.nameHtml }} />
          )}
        </button>
        {filterButton}
        {starButton}
      </StickyBar>
      {submission ? (
        /* Submission: render like a comment */
        <div className={`comment node-as-comment${contentCollapsed ? ' collapsed' : ''}`}>
          <CommentHeader
            node={node}
            karma={displayKarma}
            fullTimestamps={fullTimestamps}
            onClick={onToggleContentCollapsed}
            aside={externalLink}
          >
            <div className="comment-meta-line">
              <span className="comment-title">{node.name || `node ${node.id}`}</span>
            </div>
          </CommentHeader>
          {!contentCollapsed && <CommentBody html={node.content} />}
          {kWrap}
        </div>
      ) : (
        <>
          {/* Node header */}
          <div
            className={`node-header${contentCollapsed ? ' collapsed' : ''}`}
            onClick={onToggleContentCollapsed}
          >
            <div className="node-header-row">
              <h1 className="node-title" dangerouslySetInnerHTML={{ __html: node.nameHtml }} />
              {displayKarma >= 1 && node.templateId !== '2' && node.templateId !== '3' && (
                <span className="node-karma karma-value">{displayKarma} K</span>
              )}
              {externalLink}
            </div>
            <div className="node-header-row">
              <span className="node-meta">
                <span className="node-meta-label">by</span>
                <NodeLink id={node.creatorId} className="node-meta-link" onClick={stopPropagation}>
                  {node.owner}
                </NodeLink>
              </span>
              {node.childrenCount > 0 && (
                <button
                  className="node-children-link"
                  onClick={(e) => {
                    e.stopPropagation()
                    onScrollToComments()
                  }}
                >
                  {node.childrenCount} children
                </button>
              )}
            </div>
          </div>

          {/* Node content */}
          {!contentCollapsed && (
            <div className="node-content-box">
              {node.templateId === '14' ? (
                <pre className="node-content node-content-mono">{node.content}</pre>
              ) : (
                <div
                  className="node-content"
                  dangerouslySetInnerHTML={{ __html: node.content }}
                  onClick={handleContentClick}
                />
              )}
            </div>
          )}
          {kWrap}
        </>
      )}
    </>
  )
}
