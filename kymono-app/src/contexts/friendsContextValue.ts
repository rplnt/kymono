import { createContext } from 'react'

export interface FriendsContextValue {
  isFriend: (id: string) => boolean
}

export const FriendsContext = createContext<FriendsContextValue>({
  isFriend: () => false,
})
