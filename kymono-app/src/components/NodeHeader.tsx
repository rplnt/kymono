import type { NodeData } from '@/types'
import { useCurrentNode, useConfigValue, useFriends, useUser } from '@/contexts'
import { useContentLinks } from '@/utils/useContentLinks'
import { useGiveK } from '@/utils/useGiveK'
import { config, CONFIG_PATHS } from '@/config'
import { UserAvatar } from '@/components/Avatar'
import { ExternalLinkIcon } from '@/components/ExternalLinkIcon'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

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
  const { userId } = useUser()
  const { isFriend } = useFriends()
  const { anticsrf } = useCurrentNode()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(node.id, anticsrf)
  const handleContentClick = useContentLinks()

  const displayKarma = node.karma + k.given
  const authorClass =
    node.creatorId === userId ? ' is-self' : isFriend(node.creatorId) ? ' is-friend' : ''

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
        {onOpenFilter && (
          <button
            className={`node-filter-btn${filtered ? ' active' : ''}`}
            onClick={onOpenFilter}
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
        )}
        <button
          className={`star-btn${starred ? ' active' : ''}`}
          onClick={onToggleStar}
          title={starred ? 'Unstar' : 'Star'}
        >
          {starred ? '★' : '☆'}
        </button>
      </div>
      {node.templateId === '4' ? (
        /* Submission: render like a comment */
        <div className={`comment node-as-comment${contentCollapsed ? ' collapsed' : ''}`}>
          <div className="comment-header" onClick={onToggleContentCollapsed}>
            <UserAvatar userId={node.creatorId} imageUrl={node.creatorImageUrl} />
            <div className="comment-meta">
              <div className="comment-meta-line">
                <NodeLink
                  id={node.creatorId}
                  className={`comment-author${authorClass}`}
                  onClick={stopPropagation}
                >
                  {node.owner}
                </NodeLink>
                <Timestamp
                  createdAt={node.createdAt}
                  updatedAt={node.updatedAt}
                  fullTimestamps={fullTimestamps}
                />
                {displayKarma >= 1 && (
                  <span className="comment-karma karma-value">{displayKarma}K</span>
                )}
              </div>
              <div className="comment-meta-line">
                <span className="comment-title">{node.name || `node ${node.id}`}</span>
              </div>
            </div>
            {externalLink}
          </div>
          {!contentCollapsed && (
            <div className="comment-body">
              <div
                className="comment-content"
                dangerouslySetInnerHTML={{ __html: node.content }}
                onClick={handleContentClick}
              />
            </div>
          )}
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
