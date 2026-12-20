import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { getImageUrl } from '@/utils/parse'
import { NodeImage } from '@/components/NodeImage'
import { placeAtCaret } from '@/utils/placeAtCaret'
import { USER_TAG } from '@/utils/userSuggestions'
import type { SuggestedUser } from '@/utils/userSuggestions'

/** A list laid over a text field at the name being typed, instead of pushing what follows down */
export interface FloatingAt {
  field: RefObject<HTMLTextAreaElement | null>
  /** Where the name starts, after its `@@` */
  start: number
  caret: number
}

interface UserSuggestionsProps {
  users: readonly SuggestedUser[]
  /** Which of them Enter would take */
  active: number
  onPick: (user: SuggestedUser) => void
  floating?: FloatingAt
}

/**
 * Keeps a floating list at the line being typed: placed again as the text, the `users` in it
 * (how tall it is), the field's size, the scrolling and what is seen of the window (an
 * on-screen keyboard) change.
 */
function useFloatingAt(
  list: RefObject<HTMLDivElement | null>,
  at: FloatingAt | undefined,
  users: readonly SuggestedUser[]
) {
  const field = at?.field
  const start = at?.start
  const caret = at?.caret
  useLayoutEffect(() => {
    const el = list.current
    const input = field?.current
    if (!el || !input || start === undefined || caret === undefined) return
    const from = Math.max(0, start - USER_TAG.length)
    const place = () => placeAtCaret(el, input, from, caret)
    place()
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later)
    resized?.observe(input)
    input.addEventListener('scroll', later)
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    window.visualViewport?.addEventListener('resize', later)
    window.visualViewport?.addEventListener('scroll', later)
    return () => {
      cancelAnimationFrame(frame)
      resized?.disconnect()
      input.removeEventListener('scroll', later)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
      window.visualViewport?.removeEventListener('resize', later)
      window.visualViewport?.removeEventListener('scroll', later)
    }
  }, [list, field, start, caret, users])
}

/** The users offered for what is typed into a field, to pick one from. */
export function UserSuggestions({ users, active, onPick, floating }: UserSuggestionsProps) {
  const list = useRef<HTMLDivElement>(null)
  useFloatingAt(list, floating, users)

  if (users.length === 0) return null

  return (
    <div
      ref={list}
      className={`user-suggestions${floating ? ' user-suggestions-floating' : ''}`}
      role="listbox"
      aria-label="Users"
      // A press here must not take the focus (and the keyboard of a phone) from the field
      onMouseDown={(e) => e.preventDefault()}
    >
      {users.map((user, i) => (
        <div
          key={user.userId}
          role="option"
          aria-selected={i === active}
          className={`user-suggestion${i === active ? ' user-suggestion-active' : ''}`}
          onClick={() => onPick(user)}
        >
          <NodeImage src={getImageUrl(user.userId)} className="user-suggestion-avatar avatar-img" />
          <span className="user-suggestion-label">{user.login}</span>
        </div>
      ))}
    </div>
  )
}
