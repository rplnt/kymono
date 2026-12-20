import { NavLink, useLocation } from 'react-router-dom'
import { useConfig } from '@/contexts'
import { CONFIG_DEFAULTS } from '@/config'
import { useOrderedModules } from '@/pages/useOrderedModules'
import { isNodePath } from '@/utils/nodePath'
import { scrollToTop } from '@/utils/scroll'

interface MenuProps {
  onToggleSidePanel: () => void
  onOpenSidePanel: () => void
  onCloseSidePanel: () => void
  mailCount: number
  repliesCount: number
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `btn btn-menu${isActive ? ' active' : ''}`

interface MenuLinkProps {
  to: string
  /** The full name, for the tooltip and screen readers */
  title: string
  letter: string
  /** The small text under the letter */
  word: string
  end?: boolean
  onClick: (e: React.MouseEvent) => void
}

function MenuLink({ to, title, letter, word, end, onClick }: MenuLinkProps) {
  return (
    <NavLink
      end={end}
      to={to}
      className={navLinkClass}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      <span className="menu-letter">{letter}</span>
      <span className="menu-word">{word}</span>
    </NavLink>
  )
}

export function Menu({
  onToggleSidePanel,
  onOpenSidePanel,
  onCloseSidePanel,
  mailCount,
  repliesCount,
}: MenuProps) {
  const location = useLocation()
  const { getValue } = useConfig()
  const modules = useOrderedModules().filter((mod) =>
    getValue<boolean>(mod.menuPath, CONFIG_DEFAULTS[mod.menuPath] as boolean)
  )
  // On a node page the side panel shows the node, not the replies. The badge then
  // sits on Home, and Home opens the side panel so the replies are one click away.
  const repliesViaHome = repliesCount > 0 && isNodePath(location.pathname)
  const repliesBadge = repliesCount > 0 && <span className="menu-badge">{repliesCount}</span>

  const handleClick = (to: string) => (e: React.MouseEvent) => {
    onCloseSidePanel()
    if (location.pathname === to) {
      e.preventDefault()
      scrollToTop()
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
          <span className="hamburger-icon" />
        </button>
        {!repliesViaHome && repliesBadge}
      </div>
      <div className="menu-item">
        <MenuLink
          to="/home"
          title="Home"
          letter="H"
          word="home"
          onClick={repliesViaHome ? openRepliesViaHome : handleClick('/home')}
        />
        {repliesViaHome && repliesBadge}
      </div>
      <div className="menu-item">
        <MenuLink
          to="/bookmarks"
          title="Bookmarks"
          letter="B"
          word="book"
          onClick={handleClick('/bookmarks')}
        />
      </div>
      <div className="menu-item">
        <MenuLink end to="/k" title="K" letter="K" word="kacka" onClick={handleClick('/k')} />
      </div>
      {modules.map(({ id, label, letter, word, route }) => (
        <div key={id} className="menu-item">
          <MenuLink
            to={`/module/${route}`}
            title={label}
            letter={letter}
            word={word}
            onClick={handleClick(`/module/${route}`)}
          />
        </div>
      ))}
      <div className="menu-item menu-item-mail">
        <MenuLink to="/mail" title="Mail" letter="M" word="mail" onClick={handleClick('/mail')} />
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
