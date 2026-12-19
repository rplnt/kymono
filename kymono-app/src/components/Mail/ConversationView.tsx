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
import { BackButton, MailTopRow, ReloadButton } from './MailTopRow'
import { useNameClass } from './useNameClass'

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
  const nameClass = useNameClass()
  const name = conversation?.otherUserName || `#${otherUserId}`

  return (
    <div className="mail-view">
      <MailTopRow>
        <BackButton onClick={onBack} />
        <NodeImage
          src={getImageUrl(otherUserId)}
          className="mail-top-avatar avatar-img"
          onClick={() => navigate(`/id/${otherUserId}`)}
        />
        <NodeLink
          id={otherUserId}
          className={`conv-header-name mail-name${nameClass(otherUserId)}`}
        >
          {name}
        </NodeLink>
        <ReloadButton onClick={onReload} />
      </MailTopRow>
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
              <NodeImage
                src={getImageUrl(msg.fromId)}
                className="mail-avatar avatar-img"
                onClick={() => navigate(`/id/${msg.fromId}`)}
              />
              <div className="mail-main">
                <div className="mail-meta">
                  <NodeLink id={msg.fromId} className={`mail-name${nameClass(msg.fromId)}`}>
                    {msg.fromName}
                  </NodeLink>
                  <MailDate timestamp={msg.timestamp} />
                  {isNew(msg) && <span className="comment-badge comment-new">NEW</span>}
                </div>
                <MailBody text={msg.text} />
              </div>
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
