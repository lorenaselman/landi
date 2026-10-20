import { useEffect, useState } from 'react'

type Theme = 'system' | 'light' | 'dark'
const KEY = 'landi-theme'
const read = (): Theme => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(read)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    try {
      if (theme === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, theme)
    } catch {
      /* storage unavailable */
    }
  }, [theme])

  const next: Theme = theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system'
  const label = { system: 'Tema: automático', dark: 'Tema: oscuro', light: 'Tema: claro' }[theme]

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`${label}. Cambiar tema`}
      title={label}
      className="grid h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.5" />
        {theme === 'system' && <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />}
        {theme === 'dark' && <circle cx="12" cy="12" r="8.5" fill="currentColor" />}
      </svg>
    </button>
  )
}
