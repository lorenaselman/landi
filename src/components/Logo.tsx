import { Link } from 'react-router-dom'
import logo from '../assets/landi-logo.png'

/**
 * The original Landi wordmark, unaltered. On the cream paper it sits directly on
 * the page; in dark mode it gets a cream chip so the asset never has to be recolored.
 */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="Landi, inicio"
      className={`inline-flex items-center shrink-0 rounded-full bg-[var(--logo-chip)] px-3 py-1.5 transition-transform duration-300 ease-out hover:scale-[1.03] ${className}`}
    >
      <img src={logo} alt="Landi" width={1019} height={383} className="h-5 w-auto sm:h-6 md:h-7" />
    </Link>
  )
}
