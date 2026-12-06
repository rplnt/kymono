import { createContext } from 'react'

export interface UserContextValue {
  userId: string | null
}

export const UserContext = createContext<UserContextValue>({
  userId: null,
})
