import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { useCart } from '../lib/cart'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'
import { LIVE_SITE } from '../lib/products'
import { CONCEPT } from '../lib/concept'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-full px-2 py-2 text-sm transition-colors sm:px-3 ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`

export function Header() {
  const { scrollY } = useScroll()
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  // Pages with a filter bar pinned under the header (Explorar, the creators index) keep the header in place.
  const { pathname } = useLocation()
  const pinned = pathname.startsWith('/explorar') || pathname === '/creadores'
  const { count } = useCart()

  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0
    setHidden(!pinned && y > prev && y > 240)
    setScrolled(y > 8)
  })

  return (
    <motion.header
      className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color] duration-300 ${
        scrolled || pinned ? 'glass border-b border-line' : 'border-b border-transparent'
      }`}
      animate={{ y: hidden && !pinned ? '-100%' : '0%' }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Same promise as the live shop, in the redesign's voice. */}
      <p className="flex h-8 items-center justify-center bg-ink text-xs font-semibold tracking-wide text-bg">5% off pagando por transferencia</p>
      <div className="container-x flex h-16 items-center justify-between gap-2 md:h-20">
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-0.5 md:gap-1">
          <NavLink to="/" end className={(s) => `${navClass(s)} hidden sm:inline-flex`}>
            Tienda
          </NavLink>
          <NavLink to="/explorar" className={navClass}>
            Explorar
          </NavLink>
          {!CONCEPT && (
            <NavLink to="/creadores" className={(s) => `${navClass(s)} hidden sm:inline-flex`}>
            Creadores
          </NavLink>
          )}
          {!CONCEPT && (
            <NavLink to="/quiero-vender" className={navClass}>
            Quiero vender
          </NavLink>
          )}
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
          {!CONCEPT && (
            <a
            href={`${LIVE_SITE}/auth`}
            aria-label="Mi cuenta"
            className="hidden h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5 sm:grid"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <circle cx="12" cy="8" r="4.5" />
              <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" strokeLinecap="round" />
            </svg>
          </a>
          )}
          {CONCEPT ? (
            <a href={`${LIVE_SITE}/carrito`} aria-label="Carrito" className="grid h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5">
              <CartIcon />
            </a>
          ) : (
            <Link
              to="/carrito"
              data-cart-icon
              aria-label={count ? `Carrito, ${count} ${count === 1 ? 'pieza' : 'piezas'}` : 'Carrito vacío'}
              className="relative grid h-10 w-10 place-items-center rounded-full text-ink transition-colors hover:bg-ink/5"
            >
              <CartIcon />
              <AnimatePresence>
                {count > 0 && (
                  <motion.span
                    key={count}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                    className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold tabular-nums text-on-accent"
                    aria-hidden
                  >
                    {count}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          )}
          <ThemeToggle />
        </nav>
      </div>
    </motion.header>
  )
}

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" strokeLinejoin="round" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  )
}
