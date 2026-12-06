import { useState, useRef } from 'react'
import { submitComment } from '@/utils'
import { ContentEditor } from '@/components/ContentEditor'

interface ReplyFormProps {
  nodeId: string
  anticsrf: string | undefined
  onSubmitted: () => void
}

export function ReplyForm({ nodeId, anticsrf, onSubmitted }: ReplyFormProps) {
  const [replyTitle, setReplyTitle] = useState('')
  const [replyContent, setReplyContent] = useState('')
  const [replyError, setReplyError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  const handleSubmit = async () => {
    if (submittingRef.current) return
    if (!replyContent.trim()) return
    if (!anticsrf) {
      setReplyError('Missing CSRF token. Try reloading.')
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setReplyError(null)
    try {
      await submitComment(nodeId, replyTitle, replyContent, anticsrf)
      setReplyTitle('')
      setReplyContent('')
      await onSubmitted()
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to submit comment')
    } finally {
      setSubmitting(false)
      submittingRef.current = false
    }
  }

  return (
    <div className="reply-form">
      <input
        type="text"
        className="reply-title input-surface"
        placeholder="Title"
        value={replyTitle}
        onChange={(e) => setReplyTitle(e.target.value)}
        disabled={submitting}
        autoComplete="off"
        autoCorrect="off"
      />
      <ContentEditor
        value={replyContent}
        onChange={setReplyContent}
        disabled={submitting}
        notice={replyError && <p className="reply-error">{replyError}</p>}
      >
        <button
          className="reply-submit"
          disabled={submitting || !replyContent.trim()}
          onClick={handleSubmit}
        >
          {submitting ? 'Submitting...' : 'Add'}
        </button>
      </ContentEditor>
    </div>
  )
}
