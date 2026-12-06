import { useNavigate } from 'react-router-dom'

/** A user's picture (or a placeholder) that opens their node. */
export function UserAvatar({ userId, imageUrl }: { userId: string; imageUrl: string }) {
  const navigate = useNavigate()
  const open = (e: React.MouseEvent) => {
    e.stopPropagation()
    navigate(`/id/${userId}`)
  }

  return imageUrl ? (
    <img src={imageUrl} alt="" className="comment-avatar avatar-img" onClick={open} />
  ) : (
    <div className="comment-avatar comment-avatar-placeholder" onClick={open} />
  )
}
