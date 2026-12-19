import { useEffect, useState, useCallback } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Menu } from './Menu'
import { SidePanel } from './SidePanel'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import type { ImageTapMode, MenuPosition, PageWidth } from '@/config'
import { startMailChecker, startRepliesChecker, watchNewReplies } from '@/utils'
import { isNodePath } from '@/utils/nodePath'
import { setTitleMailCount } from '@/utils/useTitle'
import { useScrollRestoration } from '@/utils/useScrollRestoration'
import { useMenuState } from '@/utils/useMenuState'
import { usePageThemeColor, useViewportFitCover } from '@/utils/viewport'
import { useImageTap } from '@/components/ImageViewer/useImageTap'

export function Layout() {
  useScrollRestoration()
  const [sidePanelOpen, setSidePanelOpen] = useState(false)
  const [mailCount, setMailCount] = useState(0)
  const [repliesCount, setRepliesCount] = useState(0)
  const onNodePage = isNodePath(useLocation().pathname)

  // Get font size from config - reactively updates when changed in settings
  const [fontSizeValue] = useConfigValue<string>(CONFIG_PATHS.FONT_SIZE)
  const [responsiveYoutube] = useConfigValue<boolean>(CONFIG_PATHS.RESPONSIVE_YOUTUBE)
  const [responsiveImages] = useConfigValue<boolean>(CONFIG_PATHS.RESPONSIVE_IMAGES)
  const [hideMood] = useConfigValue<boolean>(CONFIG_PATHS.NODE_HIDE_MOOD)
  const [imageTap] = useConfigValue<ImageTapMode>(CONFIG_PATHS.IMAGE_TAP)
  const [pageWidth] = useConfigValue<PageWidth>(CONFIG_PATHS.PAGE_WIDTH)
  const [menuPosition] = useConfigValue<MenuPosition>(CONFIG_PATHS.MENU_POSITION)
  const [menuShrink] = useConfigValue<boolean>(CONFIG_PATHS.MENU_SHRINK)
  const menuBottom = menuPosition === 'bottom'
  const menuState = useMenuState({ shrink: menuShrink, bottom: menuBottom })
  // The side panel opens from the menu: with it open, the menu stays whole
  const menuClass = sidePanelOpen
    ? ''
    : { full: '', compact: 'menu-compact', hidden: 'menu-hidden' }[menuState]
  // At the bottom the menu has to keep clear of the home indicator, which the page then reaches
  useViewportFitCover(menuBottom)
  usePageThemeColor(menuBottom)
  const imageOverlay = useImageTap(imageTap)
  const imageTapClass = { viewer: 'zoomable-images', menu: 'image-menu-images', off: '' }[imageTap]

  const toggleSidePanel = useCallback(() => {
    setSidePanelOpen((prev) => !prev)
  }, [])

  const openSidePanel = useCallback(() => {
    setSidePanelOpen(true)
  }, [])

  const closeSidePanel = useCallback(() => {
    setSidePanelOpen(false)
  }, [])

  const clearRepliesCount = useCallback(() => setRepliesCount(0), [])

  // Apply font scale to root — menu uses px so it stays fixed
  useEffect(() => {
    const sizeMap: Record<string, number> = { S: 16, M: 18, L: 21, XL: 24 }
    document.documentElement.style.fontSize = `${sizeMap[fontSizeValue] || 16}px`
  }, [fontSizeValue])

  // Start mail checker
  useEffect(() => {
    const stop = startMailChecker((count) => {
      setMailCount(count)
      setTitleMailCount(count)
    })
    return () => {
      stop()
      setTitleMailCount(0)
    }
  }, [])

  // The count of new replies, however it is learned
  useEffect(() => watchNewReplies(setRepliesCount), [])

  // A check of the replies shows the app's own node, which would move the reader off the
  // node they are on: on a page about a node the requests for the node ask instead
  useEffect(() => (onNodePage ? undefined : startRepliesChecker()), [onNodePage])

  return (
    <div
      className={`layout ${responsiveYoutube ? 'responsive-youtube' : ''} ${responsiveImages ? 'responsive-images' : ''} ${hideMood ? 'hide-mood' : ''} ${imageTapClass ?? ''} ${pageWidth === 'narrow' ? 'narrow-pages' : ''} ${menuBottom ? 'menu-bottom' : ''} ${menuClass}`}
    >
      <Menu
        onToggleSidePanel={toggleSidePanel}
        onOpenSidePanel={openSidePanel}
        onCloseSidePanel={closeSidePanel}
        mailCount={mailCount}
        repliesCount={repliesCount}
      />
      <SidePanel
        isOpen={sidePanelOpen}
        onClose={closeSidePanel}
        onRepliesShown={clearRepliesCount}
      />
      <div className="pad" />
      <main id="app">
        <Outlet />
      </main>
      {/* With the menu at the bottom, the space under it does this */}
      {!menuBottom && <div className="page-end" />}
      {imageOverlay}
    </div>
  )
}
