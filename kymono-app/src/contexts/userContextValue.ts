import { createContext } from 'react'

export interface UserContextValue {
  userId: string | null
  /** The user's login, when the host page carries it */
  userName: string | null
}

export const UserContext = createContext<UserContextValue>({
  userId: null,
  userName: null,
})
