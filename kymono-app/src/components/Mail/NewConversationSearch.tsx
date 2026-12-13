import { useEffect, useMemo, useRef, useState } from 'react'
import type { Person } from '@/types'
import { fetchPeopleData } from '@/utils'
import type { Conversation } from '@/utils/mailConversations'
import { suggestUsers } from '@/utils/userSuggestions'
import { UserSuggestions } from '@/components/UserSuggestions'

// How many people the search for someone to write to offers at once
const MAX_RECIPIENTS = 15

interface NewConversationSearchProps {
  conversations: Conversation[]
  onSelect: (userId: string) => void
  onCancel: () => void
}

/** Finds someone to write to: among the people online, and those written with before. */
export function NewConversationSearch({
  conversations,
  onSelect,
  onCancel,
}: NewConversationSearchProps) {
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
        <button className="back-arrow" onClick={onCancel}>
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
