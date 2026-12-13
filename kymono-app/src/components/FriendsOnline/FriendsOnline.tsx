import { useMemo } from 'react'
import type { Person } from '@/types'
import { isIdle, truncate } from '@/utils'
import { NodeImage } from '@/components/NodeImage'
import { NodeLink } from '@/components/NodeLink'

interface FriendsOnlineProps {
  people: Person[]
  onNavigate?: () => void
}

function formatIdle(minutes: number, seconds: number): string {
  if (minutes === 0 && seconds === 0) return 'now'
  if (minutes === 0) return `${seconds}s`
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h`
}

export function FriendsOnline({ people, onNavigate }: FriendsOnlineProps) {
  const friends = useMemo(
    () =>
      people
        .filter((p) => p.isFriend)
        .sort((a, b) => {
          const idleA = (a.idleMinutes ?? 0) * 60 + (a.idleSeconds ?? 0)
          const idleB = (b.idleMinutes ?? 0) * 60 + (b.idleSeconds ?? 0)
          return idleA - idleB
        }),
    [people]
  )

  if (friends.length === 0) return null

  return (
    <div className="friends-online-section">
      <div className="friends-online-header">
        <span className="friends-online-title section-label">
          friends ({friends.filter((p) => !isIdle(p)).length}/{friends.length})
        </span>
      </div>

      <div className="friends-online-list">
        {friends.map((friend) => (
          <div key={friend.userId} className={`friend-entry${isIdle(friend) ? ' is-idle' : ''}`}>
            <NodeImage
              src={friend.creatorImageUrl || ''}
              alt={friend.login}
              className="friend-icon avatar-img"
            />
            <div className="friend-info">
              <div className="friend-line-1">
                <NodeLink id={friend.userId} className="friend-name" onClick={onNavigate}>
                  {friend.login}
                </NodeLink>
                {friend.idleMinutes != null && friend.idleSeconds != null && (
                  <span className="friend-idle">
                    {formatIdle(friend.idleMinutes, friend.idleSeconds)}
                  </span>
                )}
              </div>
              {friend.locationId && friend.location && (
                <div className="friend-line-2">
                  <NodeLink
                    id={friend.locationId}
                    className="friend-location"
                    title={friend.location}
                    onClick={onNavigate}
                  >
                    {truncate(friend.location, 25)}
                  </NodeLink>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
