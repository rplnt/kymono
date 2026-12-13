import { memo, useMemo } from 'react'
import type { ReactNode } from 'react'
import { useFriends, useUser } from '@/contexts'
import { markInHtml } from '@/utils/highlight'
import { useContentLinks } from '@/utils/useContentLinks'
import type { GiveKState } from '@/utils/useGiveK'
import { UserAvatar } from '@/components/Avatar'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

/** What the head of a comment says of a node: who wrote it, and when */
interface Written {
  creatorId: string
  creatorImageUrl: string
  owner: string
  createdAt: Date | null
  updatedAt: Date | null
}

interface CommentHeaderProps {
  node: Written
  /** The K of the node, with what the reader has just given */
  karma: number
  fullTimestamps: boolean
  /** A click on the header, where it does something: the links in it are not such a click */
  onClick?: () => void
  /** Shows that the click collapses what is under the header */
  collapsible?: boolean
  isNew?: boolean
  /** Said only of what is not new */
  contentChanged?: boolean
  isHardlink?: boolean
  /** Under the line of the author: the title */
  children?: ReactNode
  /** At the far end of the header */
  aside?: ReactNode
}

/** The head of anything drawn as a comment: the picture and name of its author, its time and K. */
export function CommentHeader({
  node,
  karma,
  fullTimestamps,
  onClick,
  collapsible = false,
  isNew = false,
  contentChanged = false,
  isHardlink = false,
  children,
  aside,
}: CommentHeaderProps) {
  const { userId } = useUser()
  const { isFriend } = useFriends()
  // The reader's own name and those of friends are told from the others
  const authorClass =
    node.creatorId === userId ? ' is-self' : isFriend(node.creatorId) ? ' is-friend' : ''

  return (
    <div className={`comment-header${collapsible ? ' collapsible' : ''}`} onClick={onClick}>
      <UserAvatar userId={node.creatorId} imageUrl={node.creatorImageUrl} />
      <div className="comment-meta">
        <div className="comment-meta-line">
          <NodeLink
            id={node.creatorId}
            className={`comment-author${authorClass}`}
            onClick={onClick && stopPropagation}
          >
            {node.owner}
          </NodeLink>
          <Timestamp
            createdAt={node.createdAt}
            updatedAt={node.updatedAt}
            fullTimestamps={fullTimestamps}
          />
          {karma > 0 && <span className="comment-karma karma-value">{karma}K</span>}
          {isNew && <span className="comment-badge comment-new">NEW</span>}
          {contentChanged && !isNew && (
            <span className="comment-badge comment-changed">changed</span>
          )}
          {isHardlink && <span className="comment-badge comment-hardlink">link</span>}
        </div>
        {children}
      </div>
      {aside}
    </div>
  )
}

interface CommentBodyProps {
  html: string
  /** Texts to mark wherever the content has them; must be stable between renders */
  highlight?: readonly string[]
}

/** The content of anything drawn as a comment; links to nodes in it open in the app. */
export const CommentBody = memo(function CommentBody({ html, highlight }: CommentBodyProps) {
  const onClick = useContentLinks()
  const shown = useMemo(() => (highlight ? markInHtml(html, highlight) : html), [html, highlight])
  return (
    <div className="comment-body">
      <div
        className="comment-content"
        dangerouslySetInnerHTML={{ __html: shown }}
        onClick={onClick}
      />
    </div>
  )
})

/** Where the buttons of a toolbar go; one that is null has nowhere to go and is disabled */
export interface CommentNav {
  prev: (() => void) | null
  up: () => void
  next: (() => void) | null
}

interface CommentToolbarProps {
  /** Left out, there are no prev, up and next buttons */
  nav?: CommentNav
  /** The server already reported a K from the reader */
  givenK: boolean
  k: { state: GiveKState; give: () => void }
  /** Before the K button */
  children?: ReactNode
}

/** Under anything drawn as a comment: the way to its neighbours, and the K button. */
export function CommentToolbar({ nav, givenK, k, children }: CommentToolbarProps) {
  return (
    <div className="comment-toolbar">
      {nav && (
        <>
          <button className="toolbar-btn" disabled={!nav.prev} onClick={nav.prev ?? undefined}>
            prev
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={nav.up}>
            up
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" disabled={!nav.next} onClick={nav.next ?? undefined}>
            next
          </button>
        </>
      )}
      {children}
      <span className="toolbar-k-right">
        <GiveKButton given={givenK} state={k.state} onGive={k.give} />
      </span>
    </div>
  )
}
