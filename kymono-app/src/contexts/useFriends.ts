import { useContext } from 'react'
import { FriendsContext } from './friendsContextValue'

export function useFriends() {
  return useContext(FriendsContext)
}
