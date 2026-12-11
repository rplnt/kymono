import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { getUserIdFromDom, getUserNameFromDom } from '@/utils/api'
import { UserContext } from './userContextValue'

export function UserProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => ({ userId: getUserIdFromDom(), userName: getUserNameFromDom() }), [])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}
