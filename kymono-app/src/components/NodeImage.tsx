import { useState } from 'react'
import { imageFailed, rememberFailedImage } from '@/utils/failedImages'
import { PLACEHOLDER_IMAGE_URL } from '@/utils/parse'

type NodeImageProps = Omit<React.ComponentProps<'img'>, 'src' | 'onError'> & { src: string }

/**
 * The picture of a node or user. Most lists from the server do not say who has one, so its
 * URL is a guess: when nothing loads from it, the site's placeholder is shown instead, and
 * the address is not asked for again.
 */
export function NodeImage({ src, alt = '', ...rest }: NodeImageProps) {
  // Only to render again once the picture has failed
  const [, setFailures] = useState(0)
  const shown = src && !imageFailed(src) ? src : PLACEHOLDER_IMAGE_URL

  const onError = () => {
    // A placeholder that fails as well changes nothing here, so it is not asked for again
    if (shown === PLACEHOLDER_IMAGE_URL) return
    rememberFailedImage(shown)
    setFailures((n) => n + 1)
  }

  return <img {...rest} src={shown} alt={alt} onError={onError} />
}
