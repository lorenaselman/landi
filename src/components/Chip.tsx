import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

export function Chip({
  active,
  onClick,
  children,
  layoutGroup,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  layoutGroup: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`relative min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors duration-200 ${
        active ? 'text-bg' : 'text-muted hover:text-ink'
      }`}
    >
      {active && (
        <motion.span
          layoutId={`chip-${layoutGroup}`}
          className="absolute inset-0 rounded-full bg-ink"
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
        />
      )}
      <span className="relative">{children}</span>
    </button>
  )
}
