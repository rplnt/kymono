import { useEffect, useState, useCallback } from 'react'
import { Outlet } from 'react-router-dom'
import { Menu } from './Menu'
import { SidePanel } from './SidePanel'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import type { ImageTapMode, PageWidth } from '@/config'
import { startMailChecker, startRepliesChecker } from '@/utils'
import { setTitleMailCount } from '@/utils/useTitle'
import { useScrollRestoration } from '@/utils/useScrollRestoration'
import { useImageTap } from '@/components/ImageViewer/useImageTap'

export function Layout() {
  useScrollRestoration()
  const [sidePanelOpen, setSidePanelOpen] = useState(false)
  const [mailCount, setMailCount] = useState(0)
  const [repliesCount, setRepliesCount] = useState(0)

  // Get font size from config - reactively updates when changed in settings
  const [fontSizeValue] = useConfigValue<string>(CONFIG_PATHS.FONT_SIZE)
  const [responsiveYoutube] = useConfigValue<boolean>(CONFIG_PATHS.RESPONSIVE_YOUTUBE)
  const [responsiveImages] = useConfigValue<boolean>(CONFIG_PATHS.RESPONSIVE_IMAGES)
  const [hideMood] = useConfigValue<boolean>(CONFIG_PATHS.NODE_HIDE_MOOD)
  const [imageTap] = useConfigValue<ImageTapMode>(CONFIG_PATHS.IMAGE_TAP)
  const [pageWidth] = useConfigValue<PageWidth>(CONFIG_PATHS.PAGE_WIDTH)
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

  // Start replies checker
  useEffect(() => {
    return startRepliesChecker(setRepliesCount)
  }, [])

  return (
    <div
      className={`${responsiveYoutube ? 'responsive-youtube' : ''} ${responsiveImages ? 'responsive-images' : ''} ${hideMood ? 'hide-mood' : ''} ${imageTapClass ?? ''} ${pageWidth === 'narrow' ? 'narrow-pages' : ''}`}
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
      {imageOverlay}
    </div>
  )
}
