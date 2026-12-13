import { memo, useMemo } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { MailMessage } from '@/types'
import { sanitizeMailHtml } from '@/utils'
import type { Conversation } from '@/utils/mailConversations'
import { getImageUrl } from '@/utils/parse'
import { useContentLinks } from '@/utils/useContentLinks'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'
import { MailDate } from './MailDate'
import { MailReplyForm } from './MailReplyForm'

const MailBody = memo(function MailBody({ text }: { text: string }) {
  const html = useMemo(() => sanitizeMailHtml(text), [text])
  const onClick = useContentLinks()
  return <div className="mail-body" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
})

interface ConversationViewProps {
  otherUserId: string
  /** Null where there is no mail with the user yet */
  conversation: Conversation | null
  anticsrf: string | undefined
  isNew: (msg: MailMessage) => boolean
  onBack: () => void
  onReload: () => void
  onSent: () => void
  /** Under the mail: what loads more of it */
  children?: ReactNode
}

/** The mail with one user, the latest first, under a form to write the next one. */
export function ConversationView({
  otherUserId,
  conversation,
  anticsrf,
  isNew,
  onBack,
  onReload,
  onSent,
  children,
}: ConversationViewProps) {
  const navigate = useNavigate()

  return (
    <div className="mail-view">
      <div className="conv-header">
        <button className="back-arrow" onClick={onBack}>
          &larr;
        </button>
        <NodeImage
          src={getImageUrl(otherUserId)}
          className="mail-avatar avatar-img"
          onClick={() => navigate(`/id/${otherUserId}`)}
        />
        <NodeLink id={otherUserId} className="conv-header-name">
          {conversation?.otherUserName || `#${otherUserId}`}
        </NodeLink>
        <button className="mail-reload" onClick={onReload} title="Reload">
          ↻
        </button>
      </div>
      {/* A form for each user: what is typed to one is not carried over to another */}
      <MailReplyForm
        key={otherUserId}
        otherUserId={otherUserId}
        anticsrf={anticsrf}
        onSent={onSent}
      />
      {conversation ? (
        <div className="mail-list">
          {conversation.messages.map((msg) => (
            <div key={msg.id} className="mail-entry">
              <div className="mail-meta">
                <NodeImage
                  src={getImageUrl(msg.fromId)}
                  className="mail-avatar avatar-img"
                  onClick={() => navigate(`/id/${msg.fromId}`)}
                />
                <NodeLink id={msg.fromId} className="mail-from">
                  {msg.fromName}
                </NodeLink>
                <span className="mail-arrow">&rarr;</span>
                <NodeLink id={msg.toId} className="mail-to">
                  {msg.toName}
                </NodeLink>
                {isNew(msg) && <span className="comment-badge comment-new">NEW</span>}
                <MailDate timestamp={msg.timestamp} />
              </div>
              <MailBody text={msg.text} />
            </div>
          ))}
        </div>
      ) : (
        <div className="mail-list">
          <div className="empty-state">
            <p className="empty-state-text">No messages yet</p>
          </div>
        </div>
      )}
      {children}
    </div>
  )
}
