import { memo, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { MailMessage, Page, Person } from '@/types'
import { useConfigValue, useUser } from '@/contexts'
import {
  fetchMailData,
  fetchOlderMail,
  fetchPeopleData,
  markMailRead,
  mailWasRead,
  sendMail,
  formatRelativeString,
  formatDate,
  stripHtml,
  sanitizeMailHtml,
} from '@/utils'
import { parseServerDate } from '@/utils/date'
import { getImageUrl } from '@/utils/parse'
import { useTitle } from '@/utils/useTitle'
import { useContentLinks } from '@/utils/useContentLinks'
import { joinPages, useNextPage } from '@/utils/paging'
import { loadOlderMail, saveOlderMail } from '@/utils/olderMail'
import type { OlderMail } from '@/utils/olderMail'
import { loadUnseenMail, saveUnseenMail } from '@/utils/mailUnseen'
import { suggestUsers } from '@/utils/userSuggestions'
import { LoadNextPage } from '@/components/LoadNextPage'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'
import { UserSuggestions } from '@/components/UserSuggestions'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { config, CONFIG_PATHS } from '@/config'

interface Conversation {
  otherUserId: string
  otherUserName: string
  lastMessage: MailMessage
  messages: MailMessage[]
  hasUnread: boolean
}

const sentAt = (msg: MailMessage) => parseServerDate(msg.timestamp).getTime()

const otherPartyOf = (msg: MailMessage, userId: string | null) =>
  msg.fromId === userId ? msg.toId : msg.fromId

/**
 * Mail that is new to the signed-in user: unread, or read only because the server marks
 * everything at once (`unseen`, see mailUnseen). A message they sent stays unread until
 * the recipient opens it, which is nothing new for the sender.
 */
const isNewFor = (msg: MailMessage, userId: string | null, unseen: ReadonlySet<string>) =>
  msg.fromId !== userId && (!msg.read || unseen.has(msg.id))

const NO_IDS: ReadonlySet<string> = new Set()
const NO_MAIL: MailMessage[] = []

interface LatestMail extends Page<MailMessage> {
  paged: boolean
}

const MailBody = memo(function MailBody({ text }: { text: string }) {
  const html = useMemo(() => sanitizeMailHtml(text), [text])
  const onClick = useContentLinks()
  return <div className="mail-body" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
})

function groupIntoConversations(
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

  const conversations: Conversation[] = []
  for (const [otherUserId, msgs] of map) {
    msgs.sort((a, b) => sentAt(b) - sentAt(a))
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

  conversations.sort((a, b) => sentAt(b.lastMessage) - sentAt(a.lastMessage))

  return conversations
}

type SendState = 'idle' | 'sending' | 'sent' | 'error'

function ReplyForm({
  otherUserId,
  anticsrf,
  onSent,
}: {
  otherUserId: string
  anticsrf: string | undefined
  onSent: () => void
}) {
  const [text, setText] = useState('')
  const [sendState, setSendState] = useState<SendState>('idle')

  const handleSend = async () => {
    if (!text.trim() || !anticsrf) return
    setSendState('sending')
    try {
      await sendMail(otherUserId, text.trim(), anticsrf)
      setSendState('sent')
      setText('')
      onSent()
    } catch (err) {
      console.error('Failed to send mail:', err)
      setSendState('error')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSend()
    }
  }

  useEffect(() => {
    if (sendState === 'sent' || sendState === 'error') {
      const t = setTimeout(() => setSendState('idle'), 2000)
      return () => clearTimeout(t)
    }
  }, [sendState])

  return (
    <div className="mail-reply-form">
      <textarea
        className="mail-reply-textarea input-surface"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Write a message..."
        rows={3}
        disabled={sendState === 'sending'}
      />
      <div className="mail-reply-actions">
        <button
          className="btn-outline btn-small"
          onClick={handleSend}
          disabled={!text.trim() || !anticsrf || sendState === 'sending'}
        >
          {sendState === 'sending'
            ? 'sending...'
            : sendState === 'sent'
              ? 'sent'
              : sendState === 'error'
                ? 'err'
                : 'send'}
        </button>
      </div>
    </div>
  )
}

// How many people the search for someone to write to offers at once
const MAX_RECIPIENTS = 15

function NewConversationSearch({
  conversations,
  onSelect,
  onCancel,
}: {
  conversations: Conversation[]
  onSelect: (userId: string) => void
  onCancel: () => void
}) {
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [loadingPeople, setLoadingPeople] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchPeopleData()
      .then((data) => {
        if (!cancelled) {
          setPeople(data)
          setLoadingPeople(false)
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingPeople(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const suggestions = useMemo(() => {
    const q = query.trim()
    if (!q) return []

    // People online by login, then the people written with before by name
    const contacts = conversations.map((conv) => ({
      userId: conv.otherUserId,
      login: conv.otherUserName,
    }))
    const results = suggestUsers(q, [people, contacts], MAX_RECIPIENTS)

    // If query is numeric, offer direct ID
    if (/^\d+$/.test(q) && !results.some((r) => r.userId === q)) {
      results.push({ userId: q, login: `user #${q}` })
    }

    return results.slice(0, MAX_RECIPIENTS)
  }, [query, people, conversations])

  return (
    <div className="new-conv-search">
      <div className="new-conv-header">
        <button className="conv-back" onClick={onCancel}>
          &larr;
        </button>
        <input
          ref={inputRef}
          className="new-conv-input input-surface"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && suggestions.length > 0) {
              onSelect(suggestions[0].userId)
            }
          }}
          placeholder={loadingPeople ? 'Loading people...' : 'Search by login or name...'}
        />
      </div>
      <UserSuggestions users={suggestions} active={0} onPick={(user) => onSelect(user.userId)} />
      {query.trim() && suggestions.length === 0 && !loadingPeople && (
        <div className="new-conv-empty">No matches</div>
      )}
    </div>
  )
}

export function Mail() {
  useTitle('Mail')
  const navigate = useNavigate()
  const { userId: routeUserId } = useParams<{ userId?: string }>()
  const { userId } = useUser()
  const [latest, setLatest] = useState<LatestMail | null>(null)
  // What was loaded by pages, with the latest page as it was then
  const [older, setOlderState] = useState<OlderMail | null>(loadOlderMail)
  const [anticsrf, setAnticsrf] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
  const [showNewConversation, setShowNewConversation] = useState(false)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [unseen, setUnseen] = useState<ReadonlySet<string>>(loadUnseenMail)
  // What was new in the open conversation when it was opened: shown as new while it is open
  const [justOpened, setJustOpened] = useState(NO_IDS)

  // Identifies the latest load, so an older response cannot replace a newer one
  const loadIdRef = useRef(0)
  // Unread mail the server was already asked to mark read
  const askedToReadRef = useRef(new Set<string>())

  const setOlder = useCallback((next: OlderMail | null) => {
    saveOlderMail(next)
    setOlderState(next)
  }, [])

  // The latest page as it is now first: what was read since is read there
  const messages = useMemo(
    () => (latest ? joinPages(latest.items, older?.items ?? NO_MAIL) : NO_MAIL),
    [latest, older]
  )
  const nextOffset = latest && (older ?? latest).nextOffset

  /** `quiet` keeps the current view on screen while loading (used after sending). */
  const loadData = useCallback(async (force = false, quiet = false) => {
    const loadId = ++loadIdRef.current
    if (!quiet) setLoading(true)
    setError(null)
    try {
      const result = await fetchMailData(force)
      if (loadId !== loadIdRef.current) return
      setLatest(result)
      setAnticsrf(result.anticsrf)
    } catch (err) {
      if (loadId !== loadIdRef.current) return
      console.error('Failed to load mail:', err)
      setError('Failed to load mail')
    } finally {
      if (loadId === loadIdRef.current) setLoading(false)
    }
  }, [])

  const nextPage = useNextPage(
    async () => (nextOffset === null ? null : fetchOlderMail(nextOffset)),
    (page) => {
      if (!page || !latest) return
      // Where the page has the newest mail of all, the server did not page
      const ended = page.items.some((m) => m.id === latest.items[0]?.id)
      setOlder({
        items: joinPages(messages, page.items),
        nextOffset: ended ? null : page.nextOffset,
        since: page.items.at(-1)?.timestamp ?? older?.since ?? null,
        complete: older?.complete ?? [],
      })
    }
  )

  const { cancel: cancelNextPage } = nextPage
  /** Starts over from the latest mail */
  const reload = useCallback(() => {
    cancelNextPage()
    setOlder(null)
    return loadData(true)
  }, [cancelNextPage, setOlder, loadData])

  usePullToRefresh(reload)

  useEffect(() => {
    loadData()
  }, [loadData])

  // Sync selected conversation to route param
  useEffect(() => {
    if (routeUserId) {
      setSelectedConversation(routeUserId)
      setShowNewConversation(false)
    } else {
      setSelectedConversation(null)
      setShowNewConversation(false)
    }
  }, [routeUserId])

  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent).detail === '/mail') {
        setSelectedConversation(null)
        setShowNewConversation(false)
      }
    }
    window.addEventListener('menu-nav-reset', handler)
    return () => window.removeEventListener('menu-nav-reset', handler)
  }, [])

  const conversations = useMemo(
    () => groupIntoConversations(messages, userId, unseen),
    [messages, userId, unseen]
  )

  const activeConversation = useMemo(
    () =>
      selectedConversation
        ? (conversations.find((c) => c.otherUserId === selectedConversation) ?? null)
        : null,
    [conversations, selectedConversation]
  )

  useEffect(() => {
    setJustOpened(NO_IDS)
  }, [selectedConversation])

  // A conversation is loaded further by itself: a page of all mail may have none of it. The
  // server finds it by the other user's login, so not before some of it is known, and not for
  // mail to oneself, as every mail is to or from oneself.
  const conversationLogin =
    activeConversation && activeConversation.otherUserId !== userId
      ? activeConversation.otherUserName
      : ''
  const conversationOffset =
    nextOffset === null || older?.complete.includes(selectedConversation ?? '')
      ? null
      : (activeConversation?.messages.length ?? 0)
  const conversationPage = useNextPage(
    async () => ({
      otherUserId: selectedConversation,
      page: await fetchOlderMail(conversationOffset ?? 0, conversationLogin),
    }),
    ({ otherUserId, page }) => {
      if (!latest || !otherUserId) return
      const items = joinPages(messages, page.items)
      const ended = page.nextOffset === null || items.length === messages.length
      const complete = older?.complete ?? []
      setOlder({
        items,
        nextOffset,
        since: older?.since ?? latest.items.at(-1)?.timestamp ?? null,
        complete: ended ? [...complete, otherUserId] : complete,
      })
    }
  )
  const { cancel: cancelConversationPage } = conversationPage
  useEffect(() => cancelConversationPage, [selectedConversation, cancelConversationPage])

  // Opening a conversation is what reads its mail; looking at the list reads nothing
  useEffect(() => {
    if (!activeConversation?.hasUnread) return
    const openId = activeConversation.otherUserId
    const isOpen = (msg: MailMessage) => otherPartyOf(msg, userId) === openId
    const isNew = (msg: MailMessage) => isNewFor(msg, userId, unseen)
    const ids = (msgs: MailMessage[]) => msgs.map((m) => m.id)
    const remember = (unseenIds: string[]) => {
      saveUnseenMail(unseenIds)
      setUnseen(new Set(unseenIds))
    }

    const opened = activeConversation.messages.filter(isNew)
    setJustOpened((prev) =>
      opened.every((m) => prev.has(m.id)) ? prev : new Set([...prev, ...ids(opened)])
    )
    // The server marks all mail read, not this conversation's: the rest stays new here
    const newElsewhere = ids(messages.filter((m) => isNew(m) && !isOpen(m)))
    if (unseen.size !== newElsewhere.length || !newElsewhere.every((id) => unseen.has(id))) {
      remember(newElsewhere)
    }

    // Ask once per message: asking again if the server left it unread would never end
    const unread = ids(opened.filter((m) => !m.read)).filter(
      (id) => !askedToReadRef.current.has(id)
    )
    if (unread.length === 0) return
    unread.forEach((id) => askedToReadRef.current.add(id))

    const known = new Set(ids(messages))
    // Whatever is still loading was asked for before the mail was read
    const loadId = ++loadIdRef.current
    markMailRead()
      .then((result) => {
        mailWasRead()
        // Mail that came in after the list was loaded got marked read as well
        const arrived = result.items.filter((m) => m.fromId !== userId && !known.has(m.id))
        if (arrived.length > 0) {
          remember([...newElsewhere, ...ids(arrived.filter((m) => !isOpen(m)))])
          setJustOpened((prev) => new Set([...prev, ...ids(arrived.filter(isOpen))]))
        }
        setLatest(result)
        setAnticsrf(result.anticsrf)
        // The older mail was marked with it, and is not loaded again
        setOlderState((prev) => {
          if (!prev) return prev
          const items = prev.items.map((m) => (m.toId === userId ? { ...m, read: true } : m))
          const next = { ...prev, items }
          saveOlderMail(next)
          return next
        })
      })
      .catch((err) => {
        // The mail stays unread, and is marked the next time it is loaded
        unread.forEach((id) => askedToReadRef.current.delete(id))
        console.error('Failed to mark mail as read:', err)
      })
      .finally(() => {
        if (loadId === loadIdRef.current) setLoading(false)
      })
  }, [activeConversation, messages, userId, unseen])

  const handleReplySent = useCallback(() => {
    // Pick up the sent message without replacing the conversation by a spinner
    loadData(true, true)
  }, [loadData])

  if (loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="error-container">
        <p className="error-message">{error}</p>
        <button className="btn-outline" onClick={() => loadData(true)}>
          Retry
        </button>
      </div>
    )
  }

  if (routeUserId && !/^\d+$/.test(routeUserId)) {
    return (
      <div className="error-container">
        <p className="error-message">Invalid user ID: {routeUserId}</p>
        <button className="btn-outline" onClick={() => navigate('/mail', { replace: true })}>
          Back to mail
        </button>
      </div>
    )
  }

  const formatTimestamp = (ts: string) =>
    fullTimestamps ? formatDate(parseServerDate(ts)) : formatRelativeString(ts)

  const since = older?.since ?? latest?.items.at(-1)?.timestamp
  const olderMail = nextOffset !== null && (
    <>
      <LoadNextPage
        nextOffset={nextOffset}
        loading={nextPage.loading}
        failed={nextPage.failed}
        onLoad={nextPage.load}
        label="load older mail"
      />
      {/* A page may bring only mail in conversations already listed: this says it did come */}
      {since && <p className="mail-since">loaded back to {formatDate(parseServerDate(since))}</p>}
    </>
  )
  // A mail template that predates paging gives the latest mail only
  const moreOnSite = latest && !latest.paged && (
    <div className="mail-more">
      <a href={`${config.externalBase}/id/24`} target="_blank" rel="noopener noreferrer">
        more in /id/24
      </a>
    </div>
  )

  // New conversation search view
  if (showNewConversation) {
    return (
      <div className="mail-view">
        <div className="mail-header">
          <button className="mail-reload" onClick={reload} title="Reload">
            ↻
          </button>
        </div>
        <NewConversationSearch
          conversations={conversations}
          onSelect={(uid) => {
            setShowNewConversation(false)
            setSelectedConversation(uid)
            navigate(`/mail/${uid}`, { replace: true })
          }}
          onCancel={() => setShowNewConversation(false)}
        />
      </div>
    )
  }

  // Conversation detail view (existing or empty for route-based userId)
  if (selectedConversation) {
    return (
      <div className="mail-view">
        <div className="conv-header">
          <button
            className="conv-back"
            onClick={() => {
              setSelectedConversation(null)
              navigate('/mail', { replace: true })
            }}
          >
            &larr;
          </button>
          <NodeImage
            src={getImageUrl(selectedConversation)}
            className="mail-avatar avatar-img"
            onClick={() => navigate(`/id/${selectedConversation}`)}
          />
          <NodeLink id={selectedConversation} className="conv-header-name">
            {activeConversation?.otherUserName || `#${selectedConversation}`}
          </NodeLink>
          <button className="mail-reload" onClick={reload} title="Reload">
            ↻
          </button>
        </div>
        <ReplyForm
          otherUserId={selectedConversation}
          anticsrf={anticsrf}
          onSent={handleReplySent}
        />
        {activeConversation ? (
          <div className="mail-list">
            {activeConversation.messages.map((msg) => (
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
                  {(isNewFor(msg, userId, unseen) || justOpened.has(msg.id)) && (
                    <span className="comment-badge comment-new">NEW</span>
                  )}
                  <span className="mail-date">{formatTimestamp(msg.timestamp)}</span>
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
        {conversationLogin ? (
          <LoadNextPage
            nextOffset={conversationOffset}
            loading={conversationPage.loading}
            failed={conversationPage.failed}
            onLoad={conversationPage.load}
            label="load older messages"
          />
        ) : (
          olderMail
        )}
        {moreOnSite}
      </div>
    )
  }

  // Conversation list view
  return (
    <div className="mail-view">
      <div className="mail-header">
        <button className="btn-outline btn-small" onClick={() => setShowNewConversation(true)}>
          new mail
        </button>
        <button className="mail-reload" onClick={reload} title="Reload">
          ↻
        </button>
      </div>
      {messages.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">&#9993;</div>
          <p className="empty-state-text">No mail</p>
        </div>
      ) : (
        <div className="mail-list">
          {conversations.map((conv) => (
            <div
              key={conv.otherUserId}
              className="conv-entry"
              onClick={() => {
                setSelectedConversation(conv.otherUserId)
                navigate(`/mail/${conv.otherUserId}`, { replace: true })
                window.scrollTo(0, 0)
              }}
            >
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
                  <span className="mail-date">{formatTimestamp(conv.lastMessage.timestamp)}</span>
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
      )}
      {olderMail}
      {moreOnSite}
    </div>
  )
}
