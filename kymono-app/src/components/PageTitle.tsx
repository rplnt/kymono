import { useLocation, useNavigate } from 'react-router-dom'

/**
 * The name of a page opened from the side panel (Settings, Search), with an arrow out of it:
 * back to the page it was opened from, else to the first screen.
 */
export function PageTitle({ title, backLabel }: { title: string; backLabel: string }) {
  const navigate = useNavigate()
  const location = useLocation()

  const back = () => {
    // That page's own entry, which finds it as it was left
    if (location.state?.fromPage) navigate(-1)
    else navigate('/', { replace: true })
  }

  return (
    <div className="page-title">
      <button className="back-arrow" onClick={back} aria-label={backLabel}>
        &larr;
      </button>
      <h1>{title}</h1>
    </div>
  )
}
