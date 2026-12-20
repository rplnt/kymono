import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent, RefObject, SyntheticEvent } from 'react'
import { fetchPeopleData } from './api'
import { completeTag, openTag, suggestUsers } from './userSuggestions'
import type { SuggestedUser } from './userSuggestions'

type Field = HTMLInputElement | HTMLTextAreaElement

interface UserSuggestionsOptions {
  /** The field a name is typed into */
  field: RefObject<Field | null>
  value: string
  onChange: (value: string) => void
  /** Users known where the field is, offered ahead of those online */
  users: readonly SuggestedUser[]
  /** Nothing is offered, or asked of the server, while this is off */
  enabled: boolean
}

const NO_USERS: SuggestedUser[] = []

/**
 * Offers users while a name is typed into a text field as `@@name`: the users given, then
 * those online, which are asked for once a `@@` is open and not before. `fieldProps` go
 * on the field. Enter or Tab takes the offer that is marked, the arrows mark another,
 * Escape puts the offers away; typing the closing `@@` by hand works as it always did.
 */
export function useUserSuggestions({
  field,
  value,
  onChange,
  users,
  enabled,
}: UserSuggestionsOptions) {
  // Where the caret is in the field; null while it has none, or a selection instead
  const [caret, setCaret] = useState<number | null>(null)
  const [online, setOnline] = useState<SuggestedUser[]>(NO_USERS)
  const [marked, setMarked] = useState(0)
  // The start of the tag whose offers were put away
  const [dismissed, setDismissed] = useState<number | null>(null)
  // Where the caret belongs once a name that was taken is in the field
  const caretAfterPick = useRef<number | null>(null)

  const tag = enabled && caret !== null ? openTag(value, caret) : null
  const open = tag !== null

  useEffect(() => {
    if (!open) return
    let stale = false
    fetchPeopleData().then(
      (people) => {
        if (!stale) setOnline(people)
      },
      // The users given are still offered
      () => {}
    )
    return () => {
      stale = true
    }
  }, [open])

  useLayoutEffect(() => {
    const at = caretAfterPick.current
    if (at === null) return
    caretAfterPick.current = null
    field.current?.setSelectionRange(at, at)
  }, [value, field])

  const typed = tag && tag.start !== dismissed ? tag.name : null
  const suggestions = useMemo(
    () => (typed === null ? NO_USERS : suggestUsers(typed, [users, online])),
    [typed, users, online]
  )
  const active = Math.min(marked, suggestions.length - 1)

  const track = (el: Field) => {
    const at = el.selectionStart === el.selectionEnd ? el.selectionStart : null
    setCaret(at)
    // Offers put away stay away only for the tag they were put away in
    if (dismissed !== null && (at === null || openTag(el.value, at)?.start !== dismissed)) {
      setDismissed(null)
    }
  }

  const pick = (user: SuggestedUser) => {
    if (!tag || caret === null) return
    const done = completeTag(value, tag, caret, user.login)
    caretAfterPick.current = done.caret
    setCaret(done.caret)
    onChange(done.text)
    field.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<Field>) => {
    if (suggestions.length === 0 || e.nativeEvent.isComposing) return
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'ArrowDown') setMarked((active + 1) % suggestions.length)
    else if (e.key === 'ArrowUp') {
      setMarked((active - 1 + suggestions.length) % suggestions.length)
    } else if (e.key === 'Enter' || e.key === 'Tab') pick(suggestions[active])
    else if (e.key === 'Escape') setDismissed(tag?.start ?? null)
    else return
    // The key was for the offers: not a new line, a sent form or a closed dialog
    e.preventDefault()
    e.stopPropagation()
  }

  return {
    suggestions,
    active,
    pick,
    /** Where the name being typed starts (after its `@@`), and the caret */
    at: tag && caret !== null ? { start: tag.start, caret } : null,
    fieldProps: {
      onChange: (e: ChangeEvent<Field>) => {
        setMarked(0)
        track(e.currentTarget)
        onChange(e.currentTarget.value)
      },
      onSelect: (e: SyntheticEvent<Field>) => track(e.currentTarget),
      onBlur: () => setCaret(null),
      onKeyDown,
    },
  }
}
