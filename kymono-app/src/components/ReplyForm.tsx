import { useState, useRef } from 'react'
import { submitComment } from '@/utils'
import { clearReplyDraft, loadReplyDraft, saveReplyDraft } from '@/utils/replyDrafts'
import { ContentEditor } from '@/components/ContentEditor'
import type { SuggestedUser } from '@/utils/userSuggestions'

interface ReplyFormProps {
  nodeId: string
  anticsrf: string | undefined
  onSubmitted: () => void
  /** Text of the submit button */
  submitLabel?: string
  /** The write that creates the child node; an ordinary submission unless told otherwise */
  submit?: (nodeId: string, title: string, content: string, anticsrf: string) => Promise<void>
  /** Given where users can be tagged in the content: who to offer first as @@name is typed */
  taggable?: readonly SuggestedUser[]
}

export function ReplyForm({
  nodeId,
  anticsrf,
  onSubmitted,
  submitLabel = 'Add',
  submit = submitComment,
  taggable,
}: ReplyFormProps) {
  // An unsent reply written here earlier (lost to a reload, say) is picked up again
  const [draft] = useState(() => loadReplyDraft(nodeId))
  const [replyTitle, setReplyTitle] = useState(draft?.title ?? '')
  const [replyContent, setReplyContent] = useState(draft?.content ?? '')
  const [replyError, setReplyError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  const changeTitle = (title: string) => {
    setReplyTitle(title)
    saveReplyDraft(nodeId, title, replyContent)
  }

  const changeContent = (content: string) => {
    setReplyContent(content)
    saveReplyDraft(nodeId, replyTitle, content)
  }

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
      await submit(nodeId, replyTitle, replyContent, anticsrf)
      setReplyTitle('')
      setReplyContent('')
      clearReplyDraft(nodeId)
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
        onChange={(e) => changeTitle(e.target.value)}
        disabled={submitting}
        autoComplete="off"
        autoCorrect="off"
      />
      <ContentEditor
        value={replyContent}
        onChange={changeContent}
        disabled={submitting}
        taggable={taggable}
        grows
        notice={replyError && <p className="reply-error">{replyError}</p>}
      >
        <button
          className="btn-outline"
          disabled={submitting || !replyContent.trim()}
          onClick={handleSubmit}
        >
          {submitting ? 'Submitting...' : submitLabel}
        </button>
      </ContentEditor>
    </div>
  )
}
