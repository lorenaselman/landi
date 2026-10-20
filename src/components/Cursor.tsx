import { useEffect, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'
import { useFinePointer, useReducedMotion } from '../hooks/useMedia'

/**
 * Custom cursor. Any element with `data-cursor="label"` makes it grow and show
 * the label (e.g. "ver"). Only on mouse/trackpad devices without reduced motion.
 */
export function Cursor() {
  const fine = useFinePointer()
  const reduced = useReducedMotion()
  const enabled = fine && !reduced
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const sx = useSpring(x, { stiffness: 500, damping: 40, mass: 0.4 })
  const sy = useSpring(y, { stiffness: 500, damping: 40, mass: 0.4 })
  const [label, setLabel] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  const [pressed, setPressed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    document.documentElement.classList.add('has-cursor')
    const move = (e: PointerEvent) => {
      x.set(e.clientX)
      y.set(e.clientY)
      setVisible(true)
      const target = (e.target as Element | null)?.closest?.('[data-cursor]')
      setLabel(target ? target.getAttribute('data-cursor') : null)
    }
    const leave = () => setVisible(false)
    const down = () => setPressed(true)
    const up = () => setPressed(false)
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', leave)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    return () => {
      document.documentElement.classList.remove('has-cursor')
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
    }
  }, [enabled, x, y])

  if (!enabled) return null
  const big = !!label
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[100] flex items-center justify-center rounded-full bg-ink text-bg mix-blend-normal"
      style={{ x: sx, y: sy, translateX: '-50%', translateY: '-50%' }}
      animate={{
        width: big ? 76 : 10,
        height: big ? 76 : 10,
        opacity: visible ? 1 : 0,
        scale: pressed ? 0.85 : 1,
      }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
    >
      <motion.span
        className="font-display text-sm font-medium lowercase tracking-wide"
        animate={{ opacity: big ? 1 : 0 }}
        transition={{ duration: 0.15 }}
      >
        {label}
      </motion.span>
    </motion.div>
  )
}
