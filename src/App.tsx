import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'framer-motion'
import { Header } from './components/Header'
import { Footer } from './components/Footer'
import { Cursor } from './components/Cursor'
import { SmoothScroll, useLenis } from './components/SmoothScroll'
import { ShopPage } from './pages/ShopPage'
import { DemoNotice } from './components/DemoNotice'
import { CONCEPT } from './lib/concept'
import { loadLiveCatalog } from './lib/catalog'
import { CartAddedSheet } from './components/CartAddedSheet'

// The sell page shows the real team and story, so the concept build leaves it out.
const SellPage = import.meta.env.VITE_CONCEPT === '1' ? null : lazy(() => import('./pages/SellPage'))
const ExplorePage = lazy(() => import('./pages/ExplorePage'))
const CartPage = lazy(() => import('./pages/CartPage'))
const OrderPage = lazy(() => import('./pages/OrderPage'))
const CreatorsPage = lazy(() => import('./pages/CreatorsPage'))
const CreatorPage = lazy(() => import('./pages/CreatorPage'))
// The admin panel needs the API, so the static concept build leaves it out.
const AdminPage = import.meta.env.VITE_CONCEPT === '1' ? null : lazy(() => import('./pages/AdminPage'))

function Page({ children }: { children: React.ReactNode }) {
  return (
    <motion.main
      id="contenido"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.main>
  )
}

function ScrollTopOnPageChange({ page }: { page: string }) {
  const lenis = useLenis()
  useEffect(() => {
    if (lenis) lenis.scrollTo(0, { immediate: true })
    else window.scrollTo(0, 0)
  }, [page, lenis])
  return null
}

export default function App() {
  const location = useLocation()

  useEffect(() => {
    loadLiveCatalog()
  }, [])

  // The admin panel is a tool, not part of the shop: its own layout, native cursor, no smooth scroll.
  if (AdminPage && location.pathname.startsWith('/admin')) {
    return (
      <Suspense fallback={<div className="min-h-screen" />}>
        <AdminPage />
      </Suspense>
    )
  }
  // The shop and its product overlay are one "page", so the grid stays mounted behind the panel.
  // A creator's profile and its piece overlay are one page; each profile is its own page.
  const creator = location.pathname.match(/^\/creadores\/([^/]+)/)?.[1]
  const page = creator
    ? `creador:${creator}`
    : location.pathname.startsWith('/creadores')
      ? 'creadores'
      : location.pathname.startsWith('/quiero-vender')
    ? 'vender'
    : location.pathname.startsWith('/explorar')
      ? 'explorar'
      : location.pathname.startsWith('/carrito')
        ? 'carrito'
        : location.pathname.startsWith('/pedido')
          ? 'pedido'
          : 'tienda'

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScroll>
        <a href="#contenido" className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-bg focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Saltar al contenido
        </a>
        <Cursor />
        {CONCEPT ? <DemoNotice /> : <CartAddedSheet />}
        <Header />
        <ScrollTopOnPageChange page={page} />
        <LayoutGroup>
          <AnimatePresence mode="wait">
            <Page key={page}>
              <Suspense fallback={<div className="min-h-screen" />}>
                <Routes location={location}>
                  <Route path="/" element={<ShopPage />} />
                  <Route path="/pieza/:id" element={<ShopPage />} />
                  <Route path="/explorar" element={<ExplorePage />} />
                  {!CONCEPT && <Route path="/carrito" element={<CartPage />} />}
                  {!CONCEPT && <Route path="/pedido/:token" element={<OrderPage />} />}
                  <Route path="/explorar/pieza/:id" element={<ExplorePage />} />
                  {!CONCEPT && <Route path="/creadores" element={<CreatorsPage />} />}
                  {!CONCEPT && <Route path="/creadores/:slug" element={<CreatorPage />} />}
                  {!CONCEPT && <Route path="/creadores/:slug/pieza/:id" element={<CreatorPage />} />}
                  {SellPage && <Route path="/quiero-vender" element={<SellPage />} />}
                  <Route path="*" element={<ShopPage />} />
                </Routes>
              </Suspense>
            </Page>
          </AnimatePresence>
        </LayoutGroup>
        <Footer />
      </SmoothScroll>
    </MotionConfig>
  )
}
