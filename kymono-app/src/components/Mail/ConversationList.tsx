import { useNavigate } from 'react-router-dom'
import { stripHtml } from '@/utils'
import type { Conversation } from '@/utils/mailConversations'
import { getImageUrl } from '@/utils/parse'
import { NodeImage } from '@/components/NodeImage'
import { MailDate } from './MailDate'
import { useNameClass } from './useNameClass'

interface ConversationListProps {
  conversations: Conversation[]
  /** The signed-in user, whose own mail is told as "you" */
  userId: string | null
  onOpen: (otherUserId: string) => void
}

/** The conversations, each with the start of its latest mail. */
export function ConversationList({ conversations, userId, onOpen }: ConversationListProps) {
  const navigate = useNavigate()
  const nameClass = useNameClass()

  if (conversations.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">&#9993;</div>
        <p className="empty-state-text">No mail</p>
      </div>
    )
  }

  return (
    <div className="mail-list">
      {conversations.map((conv) => (
        <div key={conv.otherUserId} className="conv-entry" onClick={() => onOpen(conv.otherUserId)}>
          <NodeImage
            src={getImageUrl(conv.otherUserId)}
            className="mail-avatar avatar-img"
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/id/${conv.otherUserId}`)
            }}
          />
          <div className="conv-body">
            <div className="conv-top">
              <span className={`conv-name mail-name${nameClass(conv.otherUserId)}`}>
                {conv.otherUserName}
              </span>
              <MailDate timestamp={conv.lastMessage.timestamp} />
              {conv.hasUnread && <span className="comment-badge comment-new">NEW</span>}
            </div>
            {/* What they wrote is theirs, the row being theirs: only the reader's own is said */}
            <div className="conv-preview">
              {conv.lastMessage.fromId === userId && <span className="conv-you">you: </span>}
              {stripHtml(conv.lastMessage.text)}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
