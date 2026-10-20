import { useState } from 'react'

/** Artist photo, or their initial when there's no photo or it fails to load. */
export function Avatar({ src, name, className = 'h-10 w-10' }: { src: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <span className={`grid shrink-0 place-items-center rounded-full bg-ink/10 text-sm font-semibold text-ink ${className}`} aria-hidden>
        {name[0]}
      </span>
    )
  }
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className={`shrink-0 rounded-full object-cover ${className}`} />
}
