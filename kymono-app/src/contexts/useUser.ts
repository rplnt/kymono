import { useContext } from 'react'
import { UserContext } from './userContextValue'

export function useUser() {
  return useContext(UserContext)
}
