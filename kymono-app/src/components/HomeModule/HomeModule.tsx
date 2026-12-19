import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { useGoneUnder } from '@/utils/useGoneUnder'

/** What every home module takes */
export interface ModuleProps {
  /** The first load bypasses the cache (pull to refresh) */
  forceRefresh?: boolean
  /** On a page of its own: shown even if it is off on Home, and with all there is */
  standalone?: boolean
}

interface HomeModuleProps {
  title: string
  slug?: string
  loading: boolean
  error: string | null
  empty: boolean
  emptyMessage?: string
  onReload: () => void
  children: React.ReactNode
}

export function HomeModule({
  title,
  slug,
  loading,
  error,
  empty,
  emptyMessage = 'No data available',
  onReload,
  children,
}: HomeModuleProps) {
  // With the sticky headers on, the header is kept on top while its module scrolls under the
  // menu; tapped there, it takes the reader back to where the module starts
  const [sticky] = useConfigValue<boolean>(CONFIG_PATHS.STICKY_HEADERS)
  const moduleRef = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLDivElement>(null)
  const pinned = useGoneUnder(moduleRef, header, !!sticky)

  const backToStart = () => {
    if (!moduleRef.current || !header.current) return
    const covered = parseFloat(getComputedStyle(header.current).top) || 0
    const top = moduleRef.current.getBoundingClientRect().top + window.scrollY - covered
    window.scrollTo({ top, behavior: 'smooth' })
  }

  return (
    <div ref={moduleRef} className="home-module">
      <div
        ref={header}
        className={`module-header${sticky ? ' sticky' : ''}${pinned ? ' pinned' : ''}`}
        onClick={pinned ? backToStart : undefined}
      >
        <span className="module-header-stub" />
        {slug ? (
          <Link
            to={`/module/${slug}`}
            className="module-title module-title-link"
            // Pinned, the header is the way back up, not to the module's page
            onClick={(e) => pinned && e.preventDefault()}
          >
            {title}
          </Link>
        ) : (
          <span className="module-title">{title}</span>
        )}
        <span className="module-header-line" />
        <button className="module-reload" onClick={onReload} title="Reload" inert={pinned}>
          ↻
        </button>
      </div>

      <div className="module-content">
        {loading && empty && (
          <div className="module-loading">
            <div className="sp-circle" />
          </div>
        )}

        {loading && !empty && (
          <div className="module-loading-overlay">
            <div className="sp-circle" />
          </div>
        )}

        {!loading && error && (
          <p className="module-error">
            {error}{' '}
            <button className="btn-outline" onClick={onReload}>
              Retry
            </button>
          </p>
        )}

        {!loading && !error && empty && <p className="module-empty">{emptyMessage}</p>}

        {children}
      </div>
    </div>
  )
}
