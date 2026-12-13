import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MailMessage } from '@/types'
import { fetchMailData, fetchOlderMail, markMailRead } from './api'
import { mailWasRead } from './mailChecker'
import { joinPages, useNextPage } from './paging'
import type { NextPage } from './paging'
import { loadOlderMail, saveOlderMail } from './olderMail'
import type { OlderMail } from './olderMail'
import { loadUnseenMail, saveUnseenMail } from './mailUnseen'
import { groupIntoConversations, isNewFor, otherPartyOf } from './mailConversations'
import type { Conversation } from './mailConversations'
import { useLoad } from './useLoad'

const NO_IDS: ReadonlySet<string> = new Set()
const NONE: string[] = []

/** What was new in a conversation when it was opened: shown as new for as long as it is open */
interface JustOpened {
  otherUserId: string | null
  ids: ReadonlySet<string>
}
const NO_MAIL: MailMessage[] = []

/** A further page of mail, as LoadNextPage takes it */
interface OlderPage extends NextPage {
  /** Null when there is no further page */
  nextOffset: number | null
}

export interface Mail {
  loading: boolean
  /** Set when the mail could not be loaded */
  failed: boolean
  anticsrf: string | undefined
  /** The server gives the mail by pages; one that does not has the rest on the site only */
  paged: boolean
  conversations: Conversation[]
  /** The open conversation, once there is mail of it */
  open: Conversation | null
  /** New to the reader, or was when the open conversation was opened */
  isNew: (msg: MailMessage) => boolean
  /** Older mail of all conversations, and how far back what is loaded goes */
  older: OlderPage
  since: string | null
  /** Older mail of the open conversation alone, where it can be asked for by itself */
  olderOfOpen: OlderPage | null
  /** Starts over from the latest mail. The same function between renders */
  startOver: () => Promise<void>
  /** Loads the latest mail again, from a spinner */
  retry: () => void
  /** Loads the latest mail again while what is shown stays. The same function between renders */
  refresh: () => void
}

/**
 * The mail of the signed-in user: the latest page, the older ones loaded under it, the
 * conversations they make, and what of it is new. Opening a conversation is what reads its
 * mail; looking at the list reads nothing.
 */
export function useMail(userId: string | null, openUserId: string | null): Mail {
  const {
    data: latest,
    loading,
    error,
    reload: loadLatest,
    setData: setLatest,
  } = useLoad(fetchMailData, { failure: 'Failed to load mail' })
  // What was loaded by pages, with the latest page as it was then
  const [older, setOlderState] = useState<OlderMail | null>(loadOlderMail)
  const [unseen, setUnseen] = useState<ReadonlySet<string>>(loadUnseenMail)
  const [justOpened, setJustOpened] = useState<JustOpened>({ otherUserId: openUserId, ids: NO_IDS })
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
  const startOver = useCallback(() => {
    cancelNextPage()
    setOlder(null)
    return loadLatest({ force: true })
  }, [cancelNextPage, setOlder, loadLatest])

  const conversations = useMemo(
    () => groupIntoConversations(messages, userId, unseen),
    [messages, userId, unseen]
  )

  const open = useMemo(
    () => (openUserId ? (conversations.find((c) => c.otherUserId === openUserId) ?? null) : null),
    [conversations, openUserId]
  )

  // What is new in the open conversation is about to be read: it is kept as what was new
  // on opening it, and what was kept of a conversation open before is dropped
  const newInOpen = useMemo(
    () =>
      open?.hasUnread
        ? open.messages.filter((m) => isNewFor(m, userId, unseen)).map((m) => m.id)
        : NONE,
    [open, userId, unseen]
  )
  const sameOpen = justOpened.otherUserId === openUserId
  const keptNew = sameOpen ? justOpened.ids : NO_IDS
  const newToKeep = newInOpen.some((id) => !keptNew.has(id))
  if (!sameOpen || newToKeep) {
    setJustOpened({
      otherUserId: openUserId,
      ids: newToKeep ? new Set([...keptNew, ...newInOpen]) : keptNew,
    })
  }

  // A conversation is loaded further by itself: a page of all mail may have none of it. The
  // server finds it by the other user's login, so not before some of it is known, and not for
  // mail to oneself, as every mail is to or from oneself.
  const openLogin = open && open.otherUserId !== userId ? open.otherUserName : ''
  const openOffset =
    nextOffset === null || older?.complete.includes(openUserId ?? '')
      ? null
      : (open?.messages.length ?? 0)
  const openPage = useNextPage(
    async () => ({
      otherUserId: openUserId,
      page: await fetchOlderMail(openOffset ?? 0, openLogin),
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
  const { cancel: cancelOpenPage } = openPage
  useEffect(() => cancelOpenPage, [openUserId, cancelOpenPage])

  // Opening a conversation is what reads its mail; looking at the list reads nothing
  useEffect(() => {
    if (!open?.hasUnread) return
    const openId = open.otherUserId
    const isOpen = (msg: MailMessage) => otherPartyOf(msg, userId) === openId
    const isNew = (msg: MailMessage) => isNewFor(msg, userId, unseen)
    const ids = (msgs: MailMessage[]) => msgs.map((m) => m.id)
    const remember = (unseenIds: string[]) => {
      saveUnseenMail(unseenIds)
      setUnseen(new Set(unseenIds))
    }

    const opened = open.messages.filter(isNew)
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
    markMailRead()
      .then((result) => {
        mailWasRead()
        // Mail that came in after the list was loaded got marked read as well
        const arrived = result.items.filter((m) => m.fromId !== userId && !known.has(m.id))
        if (arrived.length > 0) {
          remember([...newElsewhere, ...ids(arrived.filter((m) => !isOpen(m)))])
          setJustOpened((prev) =>
            prev.otherUserId === openId
              ? { ...prev, ids: new Set([...prev.ids, ...ids(arrived.filter(isOpen))]) }
              : prev
          )
        }
        // The answer is the latest mail as it is now: whatever is still loading was asked
        // for before the mail was read, and is dropped for it
        setLatest(result)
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
  }, [open, messages, userId, unseen, setLatest])

  const retry = () => {
    loadLatest({ force: true })
  }
  // After sending: picks up the sent message without replacing the conversation by a spinner
  const refresh = useCallback(() => {
    loadLatest({ force: true, quiet: true })
  }, [loadLatest])

  return {
    loading,
    failed: error !== null,
    anticsrf: latest?.anticsrf,
    paged: latest?.paged ?? true,
    conversations,
    open,
    isNew: (msg) => isNewFor(msg, userId, unseen) || keptNew.has(msg.id),
    older: { nextOffset, loading: nextPage.loading, failed: nextPage.failed, load: nextPage.load },
    since: older?.since ?? latest?.items.at(-1)?.timestamp ?? null,
    olderOfOpen: openLogin
      ? {
          nextOffset: openOffset,
          loading: openPage.loading,
          failed: openPage.failed,
          load: openPage.load,
        }
      : null,
    startOver,
    retry,
    refresh,
  }
}
