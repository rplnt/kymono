import { useNavigate } from 'react-router-dom'
import { stripHtml } from '@/utils'
import type { Conversation } from '@/utils/mailConversations'
import { getImageUrl } from '@/utils/parse'
import { NodeImage } from '@/components/NodeImage'
import { MailDate } from './MailDate'

interface ConversationListProps {
  conversations: Conversation[]
  /** The signed-in user, whose own mail is told as "you" */
  userId: string | null
  onOpen: (otherUserId: string) => void
}

/** The conversations, each with the start of its latest mail. */
export function ConversationList({ conversations, userId, onOpen }: ConversationListProps) {
  const navigate = useNavigate()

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
              <span className="conv-name">{conv.otherUserName}</span>
              {conv.hasUnread && <span className="comment-badge comment-new">NEW</span>}
              <MailDate timestamp={conv.lastMessage.timestamp} />
            </div>
            <div className="conv-preview">
              {conv.lastMessage.fromId === userId ? 'you' : conv.lastMessage.fromName}
              {': '}
              {stripHtml(conv.lastMessage.text)}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
