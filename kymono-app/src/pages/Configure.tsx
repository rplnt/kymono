import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { NodeConfiguration } from '@/types'
import { useCurrentNode, useUser } from '@/contexts'
import { config } from '@/config'
import {
  fetchNodeConfiguration,
  updateNodeTitle,
  updateNodeContent,
  moveNodeToBin,
  stripHtml,
} from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { ContentEditor } from '@/components/ContentEditor'
import { NodeLink } from '@/components/NodeLink'

type Action = 'title' | 'content' | 'bin'

interface Outcome {
  action: Action
  ok: boolean
}

export function Configure() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { userId } = useUser()
  const { setCurrentNode, setAnticsrf } = useCurrentNode()
  const navigate = useNavigate()
  // The node as the server has it; what is typed is kept apart until it is applied
  const [stored, setStoredState] = useState<NodeConfiguration | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Unsaved text belongs to the history entry, so leaving by accident does not lose it
  const [titleDraft, setTitleDraft] = useHistoryState<string | null>('configure.title', null)
  const [contentDraft, setContentDraft] = useHistoryState<string | null>('configure.content', null)
  const [busy, setBusy] = useState<Action | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [binArmed, setBinArmed] = useState(false)
  const binButtonRef = useRef<HTMLButtonElement>(null)
  // Identifies the latest load, so that an answer for an earlier one is ignored
  const loadIdRef = useRef(0)
  const leftRef = useRef(false)

  useTitle(stored ? stripHtml(stored.name) : null)

  // The side panel shows the node that is being configured
  const setStored = useCallback(
    (configuration: NodeConfiguration | null) => {
      setStoredState(configuration)
      setCurrentNode(configuration?.node ?? null)
      setAnticsrf(configuration?.anticsrf)
    },
    [setCurrentNode, setAnticsrf]
  )

  const loadData = useCallback(async () => {
    const loadId = ++loadIdRef.current
    if (!nodeId) return
    setStored(null)
    setLoading(true)
    setError(null)
    setBusy(null)
    setOutcome(null)
    setBinArmed(false)
    try {
      const configuration = await fetchNodeConfiguration(nodeId)
      if (loadId !== loadIdRef.current) return
      setStored(configuration)
    } catch (err) {
      if (loadId !== loadIdRef.current) return
      console.error('Failed to load node configuration:', err)
      setError(err instanceof Error ? err.message : 'Failed to load node')
    } finally {
      if (loadId === loadIdRef.current) setLoading(false)
    }
  }, [nodeId, setStored])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    leftRef.current = false
    return () => {
      leftRef.current = true
      setCurrentNode(null)
    }
  }, [setCurrentNode])

  // The question on the bin button is withdrawn by a click anywhere else
  useEffect(() => {
    if (!binArmed) return
    const disarm = (e: MouseEvent) => {
      if (!binButtonRef.current?.contains(e.target as Node | null)) setBinArmed(false)
    }
    document.addEventListener('click', disarm, true)
    return () => document.removeEventListener('click', disarm, true)
  }, [binArmed])

  /**
   * Send one change, then read the node again: the server answers a refused change
   * the same way as an applied one, so only the node itself tells them apart.
   */
  const apply = async (
    action: Action,
    write: (node: NodeConfiguration) => Promise<void>,
    applied: (before: NodeConfiguration, after: NodeConfiguration) => boolean
  ): Promise<boolean> => {
    if (!stored || busy) return false
    const loadId = loadIdRef.current
    // The reader may leave, or open another node, before the answer is here
    const outdated = () => leftRef.current || loadId !== loadIdRef.current
    setBusy(action)
    setOutcome(null)
    let ok = false
    try {
      await write(stored)
      const after = await fetchNodeConfiguration(stored.id)
      if (outdated()) return false
      ok = applied(stored, after)
      setStored(after)
    } catch (err) {
      if (outdated()) return false
      console.error('Failed to configure node:', err)
    }
    setBusy(null)
    setOutcome({ action, ok })
    return ok
  }

  if (loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (error || !stored) {
    return (
      <div className="error-container">
        <p className="error-message">{error ?? 'Node not found'}</p>
        <button className="btn btn-retry" onClick={() => loadData()}>
          Retry
        </button>
      </div>
    )
  }

  const title = titleDraft ?? stored.name
  const content = contentDraft ?? stored.content
  const canBin = stored.canConfigure && stored.id !== userId && stored.parentId !== config.binNodeId

  const applyTitle = async () => {
    const ok = await apply(
      'title',
      (node) => updateNodeTitle(node, title),
      (before, after) => after.name !== before.name
    )
    // The field then shows what the server made of it
    if (ok) setTitleDraft(null)
  }

  const applyContent = async () => {
    const ok = await apply(
      'content',
      (node) => updateNodeContent(node, content),
      (before, after) => after.content !== before.content
    )
    if (ok) setContentDraft(null)
  }

  const applyBin = async () => {
    if (!binArmed) {
      setBinArmed(true)
      return
    }
    setBinArmed(false)
    const ok = await apply('bin', moveNodeToBin, (_, after) => after.parentId === config.binNodeId)
    if (ok) navigate(`/id/${stored.id}`)
  }

  const edit = (action: Action, set: (value: string) => void) => (value: string) => {
    set(value)
    if (outcome?.action === action) setOutcome(null)
  }

  const status = (action: Action) =>
    outcome?.action === action && (
      <span className={`configure-status${outcome.ok ? '' : ' failed'}`} role="status">
        {outcome.ok ? 'Updated' : 'Not updated'}
      </span>
    )

  const label = (action: Action, text: string) => (busy === action ? 'Updating...' : text)

  return (
    <div className="configure-view">
      <h1 className="configure-heading">Configure</h1>
      <NodeLink id={stored.id} className="node-link configure-node">
        {stripHtml(stored.name) || `node ${stored.id}`}
      </NodeLink>

      {!stored.canConfigure && !stored.canEditContent && (
        <p className="node-readonly">prava nie sa</p>
      )}

      {stored.canConfigure && (
        <section className="configure-section">
          <label className="section-label" htmlFor="configure-title">
            Title
          </label>
          <input
            id="configure-title"
            type="text"
            className="reply-title input-surface"
            placeholder="Title"
            value={title}
            onChange={(e) => edit('title', setTitleDraft)(e.target.value)}
            disabled={busy !== null}
            autoComplete="off"
            autoCorrect="off"
          />
          <div className="configure-actions">
            <button
              className="reply-submit"
              disabled={busy !== null || title === stored.name}
              onClick={applyTitle}
            >
              {label('title', 'Update title')}
            </button>
            {status('title')}
          </div>
        </section>
      )}

      {stored.canEditContent && (
        <section className="configure-section">
          <label className="section-label" htmlFor="configure-content">
            Content
          </label>
          <ContentEditor
            id="configure-content"
            value={content}
            onChange={edit('content', setContentDraft)}
            rows={14}
            disabled={busy !== null}
          >
            <div className="configure-actions">
              <button
                className="reply-submit"
                disabled={busy !== null || content === stored.content}
                onClick={applyContent}
              >
                {label('content', 'Update content')}
              </button>
              {status('content')}
            </div>
          </ContentEditor>
        </section>
      )}

      {canBin && (
        <section className="configure-section">
          <div className="configure-actions">
            <button
              ref={binButtonRef}
              className={`reply-submit${binArmed ? ' configure-armed' : ''}`}
              disabled={busy !== null}
              onClick={applyBin}
            >
              {binArmed ? `Set parent to ${config.binNodeId}` : label('bin', 'Move to Recycle Bin')}
            </button>
            {status('bin')}
          </div>
        </section>
      )}
    </div>
  )
}
