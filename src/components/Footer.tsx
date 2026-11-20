import { Link } from 'react-router-dom'
import { LIVE_SITE, WHATSAPP } from '../lib/products'
import { CONCEPT } from '../lib/concept'

export function Footer() {
  return (
    <footer className="mt-32 border-t border-line">
      <div className="container-x flex flex-col gap-10 py-14 md:flex-row md:items-end md:justify-between">
        <div className="max-w-sm">
          <p className="font-display text-3xl font-light leading-tight">Cada pieza es única. No hay dos iguales.</p>
          <p className="mt-3 text-sm text-muted">Envíos a todo el país. Coordinamos cada entrega desde Córdoba.</p>
        </div>
        {CONCEPT ? (
          <ul className="flex gap-8 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/">Tienda</Link></li>
            <li><Link className="hover:text-ink" to="/explorar">Explorar</Link></li>
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm text-muted">
            <li><Link className="hover:text-ink" to="/">Tienda</Link></li>
            <li><Link className="hover:text-ink" to="/quiero-vender">Quiero vender</Link></li>
            <li>{CONCEPT ? <a className="hover:text-ink" href={`${LIVE_SITE}/creadores`}>Creadores</a> : <Link className="hover:text-ink" to="/creadores">Creadores</Link>}</li>
            <li><a className="hover:text-ink" href={`${LIVE_SITE}/sobre-nosotros`}>Conocé Landi</a></li>
            <li><a className="hover:text-ink" href="https://instagram.com/landi.creators" target="_blank" rel="noopener noreferrer">Instagram</a></li>
            <li><a className="hover:text-ink" href={WHATSAPP} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
            <li><a className="hover:text-ink" href={`${LIVE_SITE}/privacidad`}>Privacidad</a></li>
          </ul>
        )}
      </div>
    </footer>
  )
}
