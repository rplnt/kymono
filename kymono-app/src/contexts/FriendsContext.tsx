import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { getFriendMapFromDom } from '@/utils/api'
import { FriendsContext } from './friendsContextValue'

export function FriendsProvider({ children }: { children: ReactNode }) {
  const value = useMemo(() => {
    const friendMap = getFriendMapFromDom()
    return { isFriend: (id: string) => !!friendMap[id] }
  }, [])

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>
}
