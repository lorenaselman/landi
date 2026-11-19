import { useEffect, useState, type ComponentProps } from 'react'
import { motion } from 'framer-motion'
import { imageSrcSet, imageUrl, IMAGE_API, type Media } from '../lib/images'

type Props = ComponentProps<typeof motion.img> & {
  name: string
  /** Metadata from the image API: id, size, dominant color, blurred preview. */
  media?: Media
  /** Rendered width hint for picking a size, e.g. '25vw' or '230px'. */
  sizes?: string
}

// Attempts per photo: two tries through the image API, then the original file.
const RETRY_DELAYS = [600, 1800]

/**
 * Product photo loader.
 * 1. Paints the photo's color and a blurred preview immediately.
 * 2. Loads a right-sized WebP from /api/images (srcset), retrying on failure.
 * 3. Falls back to the original file, then to a quiet tile with the product name.
 */
export function ProductImage({ name, media, sizes, src, className = '', style, ...props }: Props) {
  const useApi = IMAGE_API && !!media
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const viaApi = useApi && attempt <= RETRY_DELAYS.length
  const failed = attempt > (useApi ? RETRY_DELAYS.length + 1 : 0) || (!viaApi && !src)

  // A different photo (e.g. gallery or next product) starts fresh.
  useEffect(() => {
    setAttempt(0)
    setLoaded(false)
  }, [src, media?.id])

  if (failed) {
    return (
      <div role="img" aria-label={`${name} (foto no disponible)`} className={`grid place-items-center bg-ink/[0.07] p-4 text-center ${className}`}>
        <span className="max-w-[16ch] text-sm font-medium leading-snug text-muted">{name}</span>
      </div>
    )
  }

  const onError = () => {
    const delay = viaApi ? RETRY_DELAYS[attempt] : 0
    window.setTimeout(() => setAttempt((a) => a + 1), delay ?? 0)
  }

  const placeholder =
    !loaded && media
      ? {
          backgroundColor: media.color ?? undefined,
          backgroundImage: media.blur ? `url("${media.blur}")` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : undefined

  return (
    <motion.img
      {...props}
      key={`${media?.id ?? src}-${attempt}`}
      src={viaApi ? imageUrl(media!.id, 640, attempt) : (src as string)}
      srcSet={viaApi ? imageSrcSet(media!.id, attempt) : undefined}
      sizes={viaApi ? (sizes ?? '100vw') : undefined}
      width={media?.width ?? undefined}
      height={media?.height ?? undefined}
      decoding="async"
      className={className}
      style={{ ...placeholder, ...(style as object) }}
      onLoad={() => setLoaded(true)}
      onError={onError}
    />
  )
}
