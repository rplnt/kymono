import type { ReactNode } from 'react'

interface LoadErrorProps {
  message: string
  onRetry: () => void
  /** What stays above the message: the tabs of the page, say */
  children?: ReactNode
}

/** In place of what could not be loaded: why, and a button to try again. */
export function LoadError({ message, onRetry, children }: LoadErrorProps) {
  return (
    <div className="error-container">
      {children}
      <p className="error-message">{message}</p>
      <button className="btn-outline" onClick={onRetry}>
        Retry
      </button>
    </div>
  )
}
