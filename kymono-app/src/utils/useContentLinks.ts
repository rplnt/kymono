import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

/**
 * Click handler for a container of user-authored HTML: links to kyberia nodes
 * (already rewritten to "/id/<id>" by localizeKyberiaLinks) open inside the app.
 * Modified clicks (new tab, new window) are left to the browser.
 */
export function useContentLinks(): (e: React.MouseEvent) => void {
  const navigate = useNavigate()

  return useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return

      const anchor = (e.target as HTMLElement).closest('a')
      const match = anchor?.getAttribute('href')?.match(/^\/id\/(\d+)/)
      if (match) {
        e.preventDefault()
        navigate(`/id/${match[1]}`)
      }
    },
    [navigate]
  )
}
