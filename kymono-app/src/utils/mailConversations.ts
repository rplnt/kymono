import type { MailMessage } from '@/types'
import { parseServerDate } from './date'

/** All the loaded mail between the signed-in user and one other, the latest first */
export interface Conversation {
  otherUserId: string
  otherUserName: string
  lastMessage: MailMessage
  messages: MailMessage[]
  hasUnread: boolean
}

const sentAt = (msg: MailMessage) => parseServerDate(msg.timestamp).getTime()

export const otherPartyOf = (msg: MailMessage, userId: string | null) =>
  msg.fromId === userId ? msg.toId : msg.fromId

/**
 * Mail that is new to the signed-in user: unread, or read only because the server marks
 * everything at once (`unseen`, see mailUnseen). A message they sent stays unread until
 * the recipient opens it, which is nothing new for the sender.
 */
export const isNewFor = (msg: MailMessage, userId: string | null, unseen: ReadonlySet<string>) =>
  msg.fromId !== userId && (!msg.read || unseen.has(msg.id))

/** The conversations the mail is of, the one written in last first. */
export function groupIntoConversations(
  messages: MailMessage[],
  userId: string | null,
  unseen: ReadonlySet<string>
): Conversation[] {
  const map = new Map<string, MailMessage[]>()

  for (const msg of messages) {
    const otherUserId = otherPartyOf(msg, userId)
    const group = map.get(otherUserId)
    if (group) {
      group.push(msg)
    } else {
      map.set(otherUserId, [msg])
    }
  }

  // Each date is read once, not at every comparison of the sorts
  const times = new Map(messages.map((msg) => [msg, sentAt(msg)]))
  const time = (msg: MailMessage) => times.get(msg) ?? 0

  const conversations: Conversation[] = []
  for (const [otherUserId, msgs] of map) {
    msgs.sort((a, b) => time(b) - time(a))
    const lastMessage = msgs[0]
    const otherUserName =
      lastMessage.fromId === otherUserId ? lastMessage.fromName : lastMessage.toName
    conversations.push({
      otherUserId,
      otherUserName,
      lastMessage,
      messages: msgs,
      hasUnread: msgs.some((m) => isNewFor(m, userId, unseen)),
    })
  }

  conversations.sort((a, b) => time(b.lastMessage) - time(a.lastMessage))

  return conversations
}
