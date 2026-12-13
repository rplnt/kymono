import icon from '@/assets/icon.png'
import { config } from '@/config'

const COLOR = '#111111'

/**
 * What the app is when installed. The page it runs in is a node of the site (`/id/<node>`), and
 * only that node is the app: the scope keeps the rest of the site out of its window. It has no
 * slash at the end, as the node opens with and without one.
 */
export function buildManifest({ origin, pathname }: { origin: string; pathname: string }) {
  const node = /^\/id\/\d+/.exec(pathname)?.[0] ?? ''
  const start = `${origin}${node}/`
  return {
    id: start,
    name: config.name,
    short_name: config.name,
    start_url: start,
    scope: node ? `${origin}${node}` : start,
    display: 'standalone',
    background_color: COLOR,
    theme_color: COLOR,
    icons: [
      { src: icon, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: icon, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

/**
 * Browsers offer to install only a page with a manifest. The app is a single script in a page of
 * the site, with nowhere to serve a file from, so the manifest is written into its own link.
 */
export function addManifest(): void {
  document.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove())
  const link = document.createElement('link')
  link.rel = 'manifest'
  const json = JSON.stringify(buildManifest(window.location))
  link.href = `data:application/manifest+json,${encodeURIComponent(json)}`
  document.head.appendChild(link)
}
