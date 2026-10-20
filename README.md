# Landi — rediseño (prototipo)

Prototipo independiente del rediseño de [landicreators.me](https://landicreators.me): tienda tipo Cosmos, detalle de pieza con transición compartida y una página **Quiero vender** con postulación en pasos.

## Correrlo

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # build de producción en dist/
pnpm lint
```

## Stack

Vite + React 19 + TypeScript · Tailwind CSS 3 (tokens en `src/index.css`) · Framer Motion · Lenis (scroll con inercia) · React Router.

- Tipografía única: `--font-brand` (Urbanist, la más cercana al logo).
- Temas claro/oscuro sobre papel (`public/textures/`), con cambio animado, guardado en `localStorage` y sin parpadeo al cargar (script en `index.html`).
- Búsqueda en vivo: `/` o ⌘K para enfocar, ↑ ↓ Enter Esc.

## Estructura

| Ruta | Qué es |
|---|---|
| `/` | Hero + grilla masonry con filtros por categoría y artista, vista **Grilla** o **Lienzo** (canvas infinito arrastrable) |
| `/explorar` | Dashboard de compra: buscador fijo arriba, panel **Artistas** (A–Z, búsqueda, filtro con reordenamiento animado) |
| `/pieza/:id` | Detalle de pieza sobre la grilla (Esc cierra, ← → navegan, swipe cambia fotos, arrastrar hacia abajo cierra en móvil) |
| `/quiero-vender` | Página para artistas, con calculadora de comisión y postulación en 3 pasos |

- `src/data/products.json` — contenido de las 43 piezas (formato listo para un CMS).
- `src/lib/products.ts` — tipos, filtros y helpers.
- `src/components/` — sistema de diseño: `Button`, `Chip`, `ProductCard`, `Masonry`, `ProductPanel`, `CanvasView`, `Cursor`, `Header`, `Logo`, `ThemeToggle`.

## Qué sigue conectado al sitio actual

Este prototipo no tiene backend. Estas acciones llevan a landicreators.me, donde siguen funcionando igual:

- **Agregar al carrito** → página de la pieza en el sitio actual (carrito y checkout con Mercado Pago).
- **Carrito**, **Mi cuenta**, **Artistas**, tienda de cada artista, Día de la Madre, Privacidad.
- **Postulación** → `/auth?mode=signup&next=/workspace/postulacion` (el mismo destino que hoy).
- **Encargar por WhatsApp** → mismo número y mensaje que hoy.

## Contenido pendiente

Los campos con `TODO: confirm with artist` en `products.json` se muestran como placeholders punteados:

- `inspiration` — "Lo que inspiró esta pieza" (las 43 piezas).
- `artist.instagram` — usuario sin @ (los 10 artistas).
