# Landi — v1: frontend antes del backend

> **Etapa guardada:** etiqueta [`v1-frontend`](https://github.com/lorenaselman/landi/releases/tag/v1-frontend) → commit `f1694d1` (19 nov 2026).
> Es el rediseño completo **antes** de construir el backend. La versión actual (backend PostgreSQL, cargador de imágenes, panel de contenido y acceso por artista) está en [`main`](https://github.com/lorenaselman/landi/tree/main).

Rediseño de la tienda de [Landi](https://landiamano.com): grilla tipo Cosmos, temas de papel claro y oscuro, búsqueda en vivo, Explorar con panel de Artistas, vista Lienzo, detalle de pieza con transición compartida y la página **Quiero vender** con postulación en pasos. En esta etapa no hay servidor: el catálogo (43 piezas, 10 artistas) está en `src/data/products.json` y las fotos se piden directo al sitio original y a Supabase.

## Cómo verla

- **En tu computadora:**
  ```bash
  git checkout v1-frontend
  pnpm install
  pnpm dev     # → http://localhost:5173 (solo funciona en esta máquina)
  ```
- **Demo para compartir:** [Landi Redesign Concept](https://claude.ai/artifact/6tZvD7gGWdDyAYS57oB1b2), la versión concepto de esta misma etapa (logo de Landi, compras desactivadas, biografías de ejemplo). Es privada: se comparte desde el menú *Share* de la página.

## Cómo se veía

| Inicio | Grilla de piezas |
|---|---|
| ![Inicio con el buscador centrado y fotos flotantes](docs/screenshots/01-inicio.jpg) | ![Grilla tipo Cosmos con filtros](docs/screenshots/03-grilla.jpg) |
| **Hover: cursor "ver" y nombre de la artista** | **Detalle de la pieza** |
| ![Tarjeta con el cursor personalizado](docs/screenshots/04-hover.jpg) | ![Panel de detalle de Cazuelas](docs/screenshots/05-detalle.jpg) |
| **Modo oscuro (papel marrón)** | **Explorar con el panel de Artistas** |
| ![Grilla en modo oscuro](docs/screenshots/06-modo-oscuro.jpg) | ![Explorar con el cajón de artistas A–Z](docs/screenshots/07-explorar-artistas.jpg) |
| **Búsqueda en vivo** | **Vista Lienzo (arrastrable)** |
| ![Resultados de búsqueda para "cer"](docs/screenshots/08-busqueda.jpg) | ![Lienzo infinito](docs/screenshots/09-lienzo.jpg) |

| Celular: inicio | Celular: detalle |
|---|---|
| <img src="docs/screenshots/10-celular-inicio.jpg" alt="Inicio en el celular" width="300"> | <img src="docs/screenshots/11-celular-detalle.jpg" alt="Detalle en el celular" width="300"> |

## El problema de las fotos (por qué vino el backend)

Al bajar hasta **Piezas**, algunas fotos aparecían y otras quedaban vacías, tanto en Grilla como en Lienzo. Lo que medimos el 19 de noviembre de 2026:

- 6 s después de recorrer la grilla, **17 de 79 fotos seguían cargando**.
- Las fotos alojadas en Supabase tardaban **3,9 s de promedio** (28 de 56 más de 3 s; algunas más de 6 s).
- Pesaban hasta **2 MB** cada una (12 MB solo las portadas) y Supabase no mandaba encabezados de caché.
- Si una foto fallaba una sola vez (como en la caída de DNS de Supabase del 20 de octubre), el sitio la reemplazaba **para siempre** por un recuadro con el nombre: no había reintentos.

> Las dos imágenes siguientes son **recreaciones**: es esta misma versión, con las condiciones que medimos aplicadas a las fotos de Supabase. El día que se guardó esta etapa Supabase respondía rápido (272 ms) y el problema no aparecía solo.

| Supabase lento (demoras de 1,5–6,5 s, como el 19 nov) | Supabase caído (como el 20 oct) |
|---|---|
| ![Grilla con fotos que todavía no cargaron](docs/screenshots/02-recreacion-fotos-lentas.jpg) | ![Grilla con recuadros con el nombre en lugar de fotos](docs/screenshots/02b-recreacion-supabase-caido.jpg) |
| 1,5 s después de llegar a Piezas: 3 de 7 fotos visibles. | Las fotos de Supabase no cargan y quedan los recuadros con el nombre. |

**Cómo se resolvió (en `main`, fase 1 del backend):** una API que descarga cada foto una sola vez, la guarda y la sirve en WebP del tamaño justo con caché permanente, más un cargador con vista previa borrosa y reintentos. Resultado: las 79 fotos en menos de 1,5 s (mediana 9 ms por foto) y la grilla pasó de ~12 MB a 3,4 MB.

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
