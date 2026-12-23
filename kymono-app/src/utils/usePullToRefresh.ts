import { useEffect, useRef } from 'react'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'

type State = 'idle' | 'pulling' | 'refreshing'

const THRESHOLD_PX = 110
const MAX_PULL_PX = 160

export function usePullToRefresh(onRefresh?: () => Promise<void> | void): void {
  const [enabled] = useConfigValue(CONFIG_PATHS.PULL_TO_REFRESH)
  const callbackRef = useRef(onRefresh)
  useEffect(() => {
    callbackRef.current = onRefresh
  })

  useEffect(() => {
    if (!enabled) return

    const app = document.getElementById('app')
    if (!app) return

    // Create indicator element
    const indicator = document.createElement('div')
    indicator.id = 'pull-refresh-indicator'
    app.prepend(indicator)

    // Add overscroll containment
    document.body.style.overscrollBehaviorY = 'contain'

    let state: State = 'idle'
    // True while a touch that began at the top of the page is in progress. Only such
    // a touch can become a pull; one that merely scrolls up to the top never does.
    let tracking = false
    let startY = 0
    let currentPull = 0

    const updateIndicator = () => {
      if (state === 'pulling') {
        indicator.className = 'pulling'
        indicator.style.height = `${currentPull}px`
        indicator.innerHTML =
          currentPull >= THRESHOLD_PX
            ? '<span class="pull-text">release to refresh</span>'
            : '<span class="pull-text">pull to refresh</span>'
      } else if (state === 'refreshing') {
        indicator.className = 'refreshing'
        indicator.style.height = ''
        indicator.innerHTML = '<div class="sp-circle"></div>'
      } else {
        indicator.className = ''
        indicator.style.height = ''
        indicator.innerHTML = ''
      }
    }

    const cancelPull = () => {
      if (state !== 'pulling') return
      state = 'idle'
      currentPull = 0
      updateIndicator()
    }

    const onTouchStart = (e: TouchEvent) => {
      // A drag in the side panel, or on the page dimmed behind it, scrolls the panel
      const inPanel = (e.target as Element).closest?.('.side-panel, .side-panel-overlay')
      tracking = state === 'idle' && window.scrollY <= 0 && !inPanel
      if (tracking) startY = e.touches[0].clientY
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || state === 'refreshing') return

      const deltaY = e.touches[0].clientY - startY
      if (deltaY <= 0) {
        cancelPull()
        return
      }

      e.preventDefault()
      state = 'pulling'
      currentPull = Math.min(deltaY, MAX_PULL_PX)
      updateIndicator()
    }

    const onTouchEnd = async () => {
      tracking = false
      if (state !== 'pulling') return
      if (currentPull < THRESHOLD_PX) {
        cancelPull()
        return
      }

      state = 'refreshing'
      currentPull = 0
      updateIndicator()
      try {
        if (callbackRef.current) {
          await callbackRef.current()
        } else {
          window.location.reload()
        }
      } catch {
        // ignore refresh errors
      }
      state = 'idle'
      updateIndicator()
    }

    // The system took over the gesture: nothing was released, so nothing refreshes
    const onTouchCancel = () => {
      tracking = false
      cancelPull()
    }

    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    document.addEventListener('touchend', onTouchEnd)
    document.addEventListener('touchcancel', onTouchCancel)

    return () => {
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('touchcancel', onTouchCancel)
      indicator.remove()
      document.body.style.overscrollBehaviorY = ''
    }
  }, [enabled])
}
