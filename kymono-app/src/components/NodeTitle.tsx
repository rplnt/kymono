import { useLocation, useNavigate } from 'react-router-dom'
import type { NodeData } from '@/types'
import { NodeLink } from './NodeLink'

/** The node a page (its stats, its K) is about: an arrow back to it, and its name as a link. */
export function NodeTitle({ node }: { node: Pick<NodeData, 'id' | 'name'> }) {
  const navigate = useNavigate()
  const location = useLocation()

  const backToNode = () => {
    // Back to the node's own entry, which finds it as it was left
    if (location.state?.fromNode) navigate(-1)
    else navigate(`/id/${node.id}`, { replace: true })
  }

  return (
    <div className="node-title">
      <button className="back-arrow" onClick={backToNode} aria-label="Back to the node">
        &larr;
      </button>
      <h1>
        <NodeLink id={node.id} className="node-link">
          {node.name || `node ${node.id}`}
        </NodeLink>
      </h1>
    </div>
  )
}
