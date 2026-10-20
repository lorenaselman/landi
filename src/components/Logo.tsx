import { Link } from 'react-router-dom'

/**
 * The original Landi wordmark, unaltered. In dark mode it sits on a light
 * "paper" chip so the asset itself never has to be recolored.
 */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="Landi, inicio"
      className={`inline-flex items-center shrink-0 rounded-full bg-paper px-3 py-1.5 transition-transform duration-300 ease-out hover:scale-[1.03] ${className}`}
    >
      <img src="/landi-logo.png" alt="Landi" width={1019} height={383} className="h-5 w-auto sm:h-6 md:h-7" />
    </Link>
  )
}
