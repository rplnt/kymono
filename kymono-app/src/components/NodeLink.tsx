import { Link } from 'react-router-dom'
import type { LinkProps } from 'react-router-dom'

/**
 * In-app link to a node. Renders a real `#/id/<id>` href, so it also works with
 * "open in new tab", and leaves modified clicks to the browser.
 */
export function NodeLink({ id, ...rest }: { id: string } & Omit<LinkProps, 'to'>) {
  return <Link to={`/id/${id}`} {...rest} />
}
