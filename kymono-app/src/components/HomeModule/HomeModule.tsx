import { Link } from 'react-router-dom'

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
  return (
    <div className="home-module">
      <div className="module-header">
        <span className="module-header-stub" />
        {slug ? (
          <Link to={`/module/${slug}`} className="module-title module-title-link">
            {title}
          </Link>
        ) : (
          <span className="module-title">{title}</span>
        )}
        <span className="module-header-line" />
        <button className="module-reload" onClick={onReload} title="Reload">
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
