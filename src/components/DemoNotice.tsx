import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { DEMO_HREF } from '../lib/concept'

/**
 * Concept build only: a permanent "concept" label, and a short notice whenever
 * someone uses an action that would lead into a real store (buy, cart, WhatsApp).
 */
export function DemoNotice() {
  const [toast, setToast] = useState(false)
  const timer = useRef<number>(0)

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]')
      if (!link || !link.getAttribute('href')?.startsWith(DEMO_HREF)) return
      e.preventDefault()
      setToast(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setToast(false), 2800)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  return (
    <>
      <p
        className="glass-strong fixed z-[60] rounded-full border border-line px-3.5 py-2 text-xs font-semibold text-ink shadow-lg"
        style={{
          left: 'max(16px, env(safe-area-inset-left, 0px))',
          bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        Concepto de rediseño de Landi · no es la tienda oficial
      </p>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4" style={{ bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))' }}>
        <AnimatePresence>
          {toast && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.25 }}
              className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-xl"
            >
              Demo: esta acción está desactivada en el concepto.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}
