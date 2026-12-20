import { useEffect, useRef, useState } from 'react'
import { sendMail } from '@/utils'
import { clearMailDraft, loadMailDraft, saveMailDraft } from '@/utils/mailDrafts'
import { useGrowingField } from '@/utils/useGrowingField'

type SendState = 'idle' | 'sending' | 'sent' | 'error'

interface MailReplyFormProps {
  otherUserId: string
  anticsrf: string | undefined
  onSent: () => void
}

/**
 * Writes a mail to one user. What is typed and not sent is kept for a while, so that
 * leaving the conversation by accident does not lose it.
 */
export function MailReplyForm({ otherUserId, anticsrf, onSent }: MailReplyFormProps) {
  const [text, setText] = useState(() => loadMailDraft(otherUserId))
  const field = useRef<HTMLTextAreaElement>(null)
  const { collapsed } = useGrowingField(field, text)

  const changeText = (typed: string) => {
    setText(typed)
    saveMailDraft(otherUserId, typed)
  }
  const [sendState, setSendState] = useState<SendState>('idle')

  const handleSend = async () => {
    if (!text.trim() || !anticsrf) return
    setSendState('sending')
    try {
      await sendMail(otherUserId, text.trim(), anticsrf)
      setSendState('sent')
      setText('')
      clearMailDraft(otherUserId)
      onSent()
    } catch (err) {
      console.error('Failed to send mail:', err)
      setSendState('error')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSend()
    }
  }

  useEffect(() => {
    if (sendState === 'sent' || sendState === 'error') {
      const t = setTimeout(() => setSendState('idle'), 2000)
      return () => clearTimeout(t)
    }
  }, [sendState])

  return (
    <div className="mail-reply-form">
      <textarea
        ref={field}
        className={`mail-reply-textarea input-surface grows-on-focus${collapsed ? ' collapsed' : ''}`}
        value={text}
        onChange={(e) => changeText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Write a message..."
        rows={3}
        disabled={sendState === 'sending'}
      />
      <div className="mail-reply-actions">
        <button
          className="btn-outline btn-small"
          onClick={handleSend}
          disabled={!text.trim() || !anticsrf || sendState === 'sending'}
        >
          {sendState === 'sending'
            ? 'Sending...'
            : sendState === 'sent'
              ? 'Sent'
              : sendState === 'error'
                ? 'Error'
                : 'Send'}
        </button>
      </div>
    </div>
  )
}
