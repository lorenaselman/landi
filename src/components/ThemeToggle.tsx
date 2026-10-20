import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

type Theme = 'light' | 'dark'
const KEY = 'landi-theme'

// index.html sets data-theme before first paint (stored choice, else system).
const current = (): Theme => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light')
const stored = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function apply(theme: Theme, animate: boolean) {
  const root = document.documentElement
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (animate && !reduced) {
    root.classList.add('theme-fade')
    window.setTimeout(() => root.classList.remove('theme-fade'), 450)
  }
  root.setAttribute('data-theme', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#422715' : '#ecddcd')
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(current)

  // Follow the system until the person picks a theme themselves.
  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (stored()) return
      const next = mql.matches ? 'dark' : 'light'
      apply(next, true)
      setTheme(next)
    }
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    apply(next, true)
    setTheme(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* storage unavailable: the choice lasts for this visit */
    }
  }

  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      aria-pressed={dark}
      title={dark ? 'Modo claro' : 'Modo oscuro'}
      className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-full text-ink transition-colors hover:bg-ink/10"
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.svg
          key={theme}
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden
          initial={{ y: 14, opacity: 0, rotate: -40 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -14, opacity: 0, rotate: 40 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          {dark ? (
            // Sun: shown in dark mode, switches to bright
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
            </>
          ) : (
            // Moon: shown in bright mode, switches to dark
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" strokeLinejoin="round" />
          )}
        </motion.svg>
      </AnimatePresence>
    </button>
  )
}
