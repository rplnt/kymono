interface LoadNextPageProps {
  /** Null when there is no further page: nothing is shown then */
  nextOffset: number | null
  loading: boolean
  failed: boolean
  onLoad: () => void
  label?: string
}

/** At the end of a list: asks the server for the next page of it. */
export function LoadNextPage({
  nextOffset,
  loading,
  failed,
  onLoad,
  label = 'load next page',
}: LoadNextPageProps) {
  if (nextOffset === null) return null
  if (loading) return <div className="sp-circle" />
  if (failed) {
    return (
      <button className="btn-outline" onClick={onLoad}>
        Retry
      </button>
    )
  }
  return (
    <button className="btn btn-show-more" onClick={onLoad}>
      {label}
    </button>
  )
}
