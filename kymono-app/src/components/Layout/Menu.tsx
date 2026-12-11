import { NavLink, useLocation } from 'react-router-dom'
import { isNodePath } from '@/utils/nodePath'

interface MenuProps {
  onToggleSidePanel: () => void
  onOpenSidePanel: () => void
  onCloseSidePanel: () => void
  mailCount: number
  repliesCount: number
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `btn btn-menu${isActive ? ' active' : ''}`

export function Menu({
  onToggleSidePanel,
  onOpenSidePanel,
  onCloseSidePanel,
  mailCount,
  repliesCount,
}: MenuProps) {
  const location = useLocation()
  // On a node page the side panel shows the node, not the replies. The badge then
  // sits on Home, and Home opens the side panel so the replies are one click away.
  const repliesViaHome = repliesCount > 0 && isNodePath(location.pathname)
  const repliesBadge = repliesCount > 0 && <span className="menu-badge">{repliesCount}</span>

  const handleClick = (to: string) => (e: React.MouseEvent) => {
    onCloseSidePanel()
    if (location.pathname === to) {
      e.preventDefault()
      window.scrollTo({ top: 0, behavior: 'smooth' })
      window.dispatchEvent(new CustomEvent('menu-nav-reset', { detail: to }))
    }
  }
  const openRepliesViaHome = (e: React.MouseEvent) => {
    // A modified click opens Home in a new tab and leaves this page as it is
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) onOpenSidePanel()
  }

  return (
    <nav id="main-menu" role="navigation" aria-label="Main navigation">
      <div className="menu-item menu-item-sidebar">
        <button
          className="btn btn-menu btn-sidebar"
          onClick={onToggleSidePanel}
          title="Menu"
          aria-label="Toggle side panel"
        >
          <span className="hamburger-icon">☰</span>
        </button>
        {!repliesViaHome && repliesBadge}
      </div>
      <div className="menu-item">
        <NavLink
          to="/home"
          className={navLinkClass}
          title="Home"
          onClick={repliesViaHome ? openRepliesViaHome : handleClick('/home')}
        >
          H
        </NavLink>
        {repliesViaHome && repliesBadge}
      </div>
      <div className="menu-item">
        <NavLink
          to="/bookmarks"
          className={navLinkClass}
          title="Bookmarks"
          onClick={handleClick('/bookmarks')}
        >
          B
        </NavLink>
      </div>
      <div className="menu-item">
        <NavLink end to="/k" className={navLinkClass} title="K" onClick={handleClick('/k')}>
          K
        </NavLink>
      </div>
      <div className="menu-item menu-item-mail">
        <NavLink to="/mail" className={navLinkClass} title="Mail" onClick={handleClick('/mail')}>
          M
        </NavLink>
        {mailCount > 0 && <span className="menu-badge">{mailCount}</span>}
      </div>
      <NavLink
        to="/starred"
        className="menu-star-link"
        title="Starred"
        onClick={handleClick('/starred')}
      >
        &#9733;
      </NavLink>
    </nav>
  )
}
