import { useState, type ComponentProps } from 'react'
import { motion } from 'framer-motion'

/** Product photo that degrades to a quiet paper tile with the name if the file can't load. */
export function ProductImage({ name, className = '', ...props }: ComponentProps<typeof motion.img> & { name: string }) {
  const [failed, setFailed] = useState(false)
  if (failed || !props.src) {
    return (
      <div role="img" aria-label={`${name} (foto no disponible)`} className={`grid place-items-center bg-ink/[0.07] p-4 text-center ${className}`}>
        <span className="max-w-[16ch] text-sm font-medium leading-snug text-muted">{name}</span>
      </div>
    )
  }
  return <motion.img {...props} className={className} onError={() => setFailed(true)} />
}
