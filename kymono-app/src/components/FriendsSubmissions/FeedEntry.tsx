import { useNavigate } from 'react-router-dom'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'

interface FeedEntryProps {
  id: string
  title: string
  creatorId: string
  creatorImageUrl: string
  author: string
  parentId: string
  parentName: string
  /** Plain text; a trailing "..." (added by the server when it cut the text) is shown as [...] */
  content: string
  karma: number
  date?: string
}

/** One submission in a home module feed: who, where, and the beginning of the text. */
export function FeedEntry({
  id,
  title,
  creatorId,
  creatorImageUrl,
  author,
  parentId,
  parentName,
  content,
  karma,
  date,
}: FeedEntryProps) {
  const navigate = useNavigate()
  const truncated = content.endsWith('...')

  return (
    <div className="fs-entry">
      <div className="fs-meta">
        <NodeImage
          src={creatorImageUrl}
          loading="lazy"
          className="fs-avatar avatar-img"
          onClick={() => navigate(`/id/${creatorId}`)}
        />
        <NodeLink id={creatorId} className="fs-author">
          {author}
        </NodeLink>
        {date !== undefined && <span className="fs-date">{date}</span>}
        {karma > 0 && <span className="fs-karma karma-value">{karma}K</span>}
      </div>
      <div className="fs-title-line text-fade-right">
        <NodeLink id={id} className="fs-title">
          {title}
        </NodeLink>
        <span className="fs-in">
          {' in '}
          <NodeLink id={parentId} className="fs-parent">
            {parentName}
          </NodeLink>
        </span>
      </div>
      <div className="fs-content text-fade-right">
        {content ? (
          <>
            {truncated ? content.slice(0, -3) : content}
            {truncated && <span className="fs-truncated">[...]</span>}
          </>
        ) : (
          <span className="fs-content-empty">...</span>
        )}
      </div>
    </div>
  )
}
