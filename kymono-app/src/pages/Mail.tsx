import { useState, useEffect } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useUser } from '@/contexts'
import { formatDate } from '@/utils'
import { parseServerDate } from '@/utils/date'
import { useTitle } from '@/utils/useTitle'
import { useMail } from '@/utils/useMail'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { LoadError } from '@/components/LoadError'
import { LoadNextPage } from '@/components/LoadNextPage'
import { ConversationList, ConversationView, NewConversationSearch } from '@/components/Mail'
import { config } from '@/config'

/** Marks the history entry of a conversation opened from the list, which is then one step back */
const FROM_LIST = { fromMailList: true }

/** The mail: the list of conversations, one of them, or the search for someone to write to. */
export function Mail() {
  useTitle('Mail')
  const navigate = useNavigate()
  const location = useLocation()
  const { userId: routeUserId } = useParams<{ userId?: string }>()
  const selectedConversation = routeUserId ?? null
  const { userId } = useUser()
  const mail = useMail(userId, selectedConversation)
  const [showNewConversation, setShowNewConversation] = useState(false)
  // The search for someone to write to is over once the route moves on, to them or elsewhere
  const [shownRoute, setShownRoute] = useState(routeUserId)
  if (shownRoute !== routeUserId) {
    setShownRoute(routeUserId)
    setShowNewConversation(false)
  }

  usePullToRefresh(mail.startOver)

  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent).detail === '/mail') {
        setShowNewConversation(false)
      }
    }
    window.addEventListener('menu-nav-reset', handler)
    return () => window.removeEventListener('menu-nav-reset', handler)
  }, [])

  const openConversation = (id: string) => navigate(`/mail/${id}`, { state: FROM_LIST })

  const backToList = () => {
    // Back to the list's own entry, so that the browser's back button then leaves the mail
    if (location.state?.fromMailList) navigate(-1)
    else navigate('/mail', { replace: true })
  }

  if (mail.loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (mail.failed) {
    return <LoadError message="Failed to load mail" onRetry={mail.retry} />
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

  const { older, olderOfOpen, since } = mail
  const olderMail = older.nextOffset !== null && (
    <>
      <LoadNextPage
        nextOffset={older.nextOffset}
        loading={older.loading}
        failed={older.failed}
        onLoad={older.load}
        label="load older mail"
      />
      {/* A page may bring only mail in conversations already listed: this says it did come */}
      {since && <p className="mail-since">loaded back to {formatDate(parseServerDate(since))}</p>}
    </>
  )
  // A mail template that predates paging gives the latest mail only
  const moreOnSite = !mail.paged && (
    <div className="mail-more">
      <a
        href={`${config.externalBase}/id/${config.mailNodeId}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        more in /id/{config.mailNodeId}
      </a>
    </div>
  )
  const reloadButton = (
    <button className="mail-reload" onClick={mail.startOver} title="Reload">
      ↻
    </button>
  )

  if (selectedConversation) {
    return (
      <ConversationView
        otherUserId={selectedConversation}
        conversation={mail.open}
        anticsrf={mail.anticsrf}
        isNew={mail.isNew}
        onBack={backToList}
        onReload={mail.startOver}
        onSent={mail.refresh}
      >
        {/* A conversation is loaded further by itself, once some of it is there to go by */}
        {olderOfOpen ? (
          <LoadNextPage
            nextOffset={olderOfOpen.nextOffset}
            loading={olderOfOpen.loading}
            failed={olderOfOpen.failed}
            onLoad={olderOfOpen.load}
            label="load older messages"
          />
        ) : (
          olderMail
        )}
        {moreOnSite}
      </ConversationView>
    )
  }

  if (showNewConversation) {
    return (
      <div className="mail-view">
        <div className="mail-header">{reloadButton}</div>
        <NewConversationSearch
          conversations={mail.conversations}
          onSelect={openConversation}
          onCancel={() => setShowNewConversation(false)}
        />
      </div>
    )
  }

  return (
    <div className="mail-view">
      <div className="mail-header">
        <button className="btn-outline btn-small" onClick={() => setShowNewConversation(true)}>
          new mail
        </button>
        {reloadButton}
      </div>
      <ConversationList
        conversations={mail.conversations}
        userId={userId}
        onOpen={openConversation}
      />
      {olderMail}
      {moreOnSite}
    </div>
  )
}
