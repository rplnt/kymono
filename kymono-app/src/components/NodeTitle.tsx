import { useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { NodeData } from '@/types'
import { NodeLink } from './NodeLink'
import { StickyBar, StickyBarTitle } from './StickyBar'

/**
 * The node a page (its stats, its K) is about: an arrow back to it, and its name as a link.
 * Its name stays in the sticky bar once the title has gone under the menu.
 */
export function NodeTitle({ node }: { node: Pick<NodeData, 'id' | 'name'> }) {
  const navigate = useNavigate()
  const location = useLocation()
  const titleEnd = useRef<HTMLDivElement>(null)
  const name = node.name || `node ${node.id}`

  const backToNode = () => {
    // Back to the node's own entry, which finds it as it was left
    if (location.state?.fromNode) navigate(-1)
    else navigate(`/id/${node.id}`, { replace: true })
  }

  return (
    <>
      <div className="node-title">
        <button className="back-arrow" onClick={backToNode} aria-label="Back to the node">
          &larr;
        </button>
        <h1>
          <NodeLink id={node.id} className="node-link">
            {name}
          </NodeLink>
        </h1>
      </div>
      <div ref={titleEnd} />
      <StickyBar headerEnd={titleEnd} label="Node">
        <StickyBarTitle>
          <span>{name}</span>
        </StickyBarTitle>
      </StickyBar>
    </>
  )
}
