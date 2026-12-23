import { useFriends, useUser } from '@/contexts'

/** The class that sets the reader's own name and those of friends apart, as in comments */
export function useNameClass(): (userId: string) => string {
  const { userId: me } = useUser()
  const { isFriend } = useFriends()
  return (userId) => (userId === me ? ' is-self' : isFriend(userId) ? ' is-friend' : '')
}
