import { Link } from 'react-router-dom'
import { CONCEPT } from '../lib/concept'

/**
 * The original Landi wordmark, unaltered. On the cream paper it sits directly on
 * the page; in dark mode it gets a cream chip so the asset never has to be recolored.
 */
export function Logo({ className = '' }: { className?: string }) {
  if (CONCEPT) {
    // Neutral placeholder wordmark for the shareable concept.
    return (
      <Link to="/" aria-label="Taller, inicio" className={`inline-flex shrink-0 items-baseline gap-0.5 text-[26px] font-light leading-none tracking-[-0.04em] ${className}`}>
        taller<span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
      </Link>
    )
  }
  return (
    <Link
      to="/"
      aria-label="Landi, inicio"
      className={`inline-flex items-center shrink-0 rounded-full bg-[var(--logo-chip)] px-3 py-1.5 transition-transform duration-300 ease-out hover:scale-[1.03] ${className}`}
    >
      <img src="/landi-logo.png" alt="Landi" width={1019} height={383} className="h-5 w-auto sm:h-6 md:h-7" />
    </Link>
  )
}
