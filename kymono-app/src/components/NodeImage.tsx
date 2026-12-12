import { useState } from 'react'
import { PLACEHOLDER_IMAGE_URL } from '@/utils/parse'

type NodeImageProps = Omit<React.ComponentProps<'img'>, 'src' | 'onError'> & { src: string }

/**
 * The picture of a node or user. Most lists from the server do not say who has one, so its
 * URL is a guess: when nothing loads from it, the site's placeholder is shown instead.
 */
export function NodeImage({ src, alt = '', ...rest }: NodeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const shown = src && src !== failedSrc ? src : PLACEHOLDER_IMAGE_URL

  // A placeholder that fails as well changes nothing here, so it is not asked for again
  return <img {...rest} src={shown} alt={alt} onError={() => setFailedSrc(src)} />
}
