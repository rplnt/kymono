import { useNavigate } from 'react-router-dom'
import { NodeImage } from '@/components/NodeImage'

/** A user's picture (or the placeholder) that opens their node. */
export function UserAvatar({ userId, imageUrl }: { userId: string; imageUrl: string }) {
  const navigate = useNavigate()
  const open = (e: React.MouseEvent) => {
    e.stopPropagation()
    navigate(`/id/${userId}`)
  }

  return <NodeImage src={imageUrl} className="comment-avatar avatar-img" onClick={open} />
}
