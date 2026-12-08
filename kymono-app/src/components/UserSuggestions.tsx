import { getImageUrl } from '@/utils/parse'
import type { SuggestedUser } from '@/utils/userSuggestions'

interface UserSuggestionsProps {
  users: readonly SuggestedUser[]
  /** Which of them Enter would take */
  active: number
  onPick: (user: SuggestedUser) => void
  /** Laid over what follows the field instead of pushing it down */
  floating?: boolean
}

/** The users offered for what is typed into a field, to pick one from. */
export function UserSuggestions({ users, active, onPick, floating }: UserSuggestionsProps) {
  if (users.length === 0) return null

  return (
    <div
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
          <img
            // Not every id has a picture to ask for
            src={getImageUrl(user.userId) || undefined}
            alt=""
            className="user-suggestion-avatar avatar-img"
          />
          <span className="user-suggestion-label">{user.login}</span>
        </div>
      ))}
    </div>
  )
}
