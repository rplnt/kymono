import type { GiveKState } from '@/utils/useGiveK'

interface GiveKButtonProps {
  /** The server already reported a K from this user. */
  given: boolean
  state: GiveKState
  onGive: () => void
}

export function GiveKButton({ given, state, onGive }: GiveKButtonProps) {
  if (given || state === 'ok') return <span className="give-k-given">k given</span>
  if (state === 'nehul') return <span className="give-k-err">nehul</span>
  if (state === 'neda-sa') return <span className="give-k-err">neda sa</span>
  if (state === 'error') {
    // The request itself failed, so trying again is safe
    return (
      <button className="give-k-btn give-k-err" onClick={onGive}>
        err
      </button>
    )
  }
  return (
    <button className="give-k-btn" onClick={onGive} disabled={state === 'sending'}>
      give k
    </button>
  )
}
