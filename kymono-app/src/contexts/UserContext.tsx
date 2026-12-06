import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { getUserIdFromDom } from '@/utils/api'
import { UserContext } from './userContextValue'

export function UserProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => ({ userId: getUserIdFromDom() }), [])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}
