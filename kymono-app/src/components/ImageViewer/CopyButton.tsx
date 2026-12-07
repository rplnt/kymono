import { useEffect, useRef, useState } from 'react'
import { copyText } from '@/utils/imageUrl'

interface CopyButtonProps {
  /** What goes on the clipboard */
  text: string
  label: string
  className?: string
  role?: string
  /** Called once "Copied" has been shown */
  onCopied?: () => void
}

/** How long the outcome replaces the label */
const FEEDBACK_MS = 1000

/** A button that copies `text` and says for a moment whether that worked. */
export function CopyButton({ text, label, className, role, onCopied }: CopyButtonProps) {
  const [outcome, setOutcome] = useState<'copied' | 'failed' | null>(null)
  const mounted = useRef(true)
  // From the tap until the outcome is off the button again: taps in between do nothing
  const busy = useRef(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  const copy = async () => {
    if (busy.current) return
    busy.current = true
    const ok = await copyText(text)
    // Gone while the browser was copying: nothing left to say, and nothing to close
    if (!mounted.current) return
    setOutcome(ok ? 'copied' : 'failed')
    timer.current = window.setTimeout(() => {
      busy.current = false
      setOutcome(null)
      if (ok) onCopied?.()
    }, FEEDBACK_MS)
  }

  return (
    <button type="button" role={role} className={className} onClick={copy} aria-live="polite">
      {outcome === 'copied' ? 'Copied' : outcome === 'failed' ? 'Copy failed' : label}
    </button>
  )
}
