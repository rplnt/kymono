import { useCallback, useRef, useState } from 'react'
import { giveKarma } from './api'
import type { GiveKarmaResult } from './api'

export type GiveKState = 'idle' | 'sending' | 'error' | GiveKarmaResult

/**
 * Give K to one node. `given` is 1 once this session's K went through, so callers
 * can add it to the karma the server reported.
 */
export function useGiveK(nodeId: string, anticsrf: string | undefined) {
  const [state, setState] = useState<GiveKState>('idle')
  const stateRef = useRef(state)

  const set = (next: GiveKState) => {
    stateRef.current = next
    setState(next)
  }

  const give = useCallback(async () => {
    if (stateRef.current !== 'idle' && stateRef.current !== 'error') return
    set('sending')
    try {
      set(await giveKarma(nodeId, anticsrf))
    } catch {
      set('error')
    }
  }, [nodeId, anticsrf])

  return { state, give, given: state === 'ok' ? 1 : 0 }
}
