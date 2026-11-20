# Landi — rediseño (prototipo)

## Etapas del proyecto

| Etapa | Dónde | Qué tiene |
|---|---|---|
| **v1 — Frontend** | etiqueta [`v1-frontend`](https://github.com/lorenaselman/landi/releases/tag/v1-frontend) · rama [`frontend-v1`](https://github.com/lorenaselman/landi/tree/frontend-v1) | Rediseño completo sin servidor. Capturas y el problema de las fotos documentado en su README. |
| **Fase 1 — Cargador de imágenes** | commit `f334240` | PostgreSQL, importador de landiamano.com, `/api/images` con WebP y caché. |
| **Fase 2 — Catálogo, búsqueda y panel** | commits `be3f2a3` · `a9ab292` | API del catálogo, búsqueda tolerante a errores, panel `/admin` y acceso por artista. |
| **Carrito y pedidos** | commit `1e57b43` | Carrito, finalizar compra (transferencia y Mercado Pago), página del pedido y pestaña Pedidos en el panel. |
| **Creadores** | ver abajo | `/creadores` y perfil de cada artista, importador desde el sitio actual, reseñas de compradores y pestaña *Reseñas* en el panel. |

Prototipo independiente del rediseño de [landicreators.me](https://landicreators.me): tienda tipo Cosmos, detalle de pieza con transición compartida y una página **Quiero vender** con postulación en pasos.

## Video del recorrido

[![Recorrido de 19 s por el sitio: inicio, una pieza, el carrito y Explorar](docs/media/landi-scroll-tour.gif)](docs/media/landi-scroll-tour.mp4)

Recorrido de 19 segundos: inicio → detalle de una pieza → "Agregar al carrito" → **Tu carrito** → **Explorar**. Hacé clic en la animación para ver el [MP4 en 1280 px](docs/media/landi-scroll-tour.mp4).

Para volver a grabarlo en 1080p (queda en `video/`, que no se sube):

```bash
pnpm dev                                   # sitio + API
VITE_SHOWCASE=1 pnpm dev:web --port 5174   # en otra terminal
pnpm record:scroll                         # → video/landi-scroll-tour.mp4
```

## Correrlo

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # build de producción en dist/
pnpm lint
```

## Backend (fase 1: cargador de imágenes)

API en Node + TypeScript (Hono) con base de datos **PostgreSQL**. En local corre con PGlite (Postgres en WebAssembly, sin instalar nada) en `server/data/`; el SQL de `server/migrations/` funciona igual en Supabase o cualquier Postgres.

```bash
pnpm db:import     # trae el catálogo de landiamano.com, guarda cada foto original y actualiza src/data/products.json
pnpm images:warm   # genera todas las versiones WebP (160, 320, 640, 1024, 1600 px)
pnpm dev           # sitio (5173) + API (8787); Vite reenvía /api a la API
pnpm test          # pruebas del pipeline, la API y el importador
pnpm build && pnpm start   # producción: la API también sirve el sitio compilado
```

| Endpoint | Qué hace |
|---|---|
| `GET /api/images/:id?w=640` | Foto en WebP del tamaño pedido (se redondea al tamaño generado más cercano). Caché permanente. |
| `GET /api/health` | Cantidad de productos y estado de las fotos. |

- Tablas: `artists`, `products`, `product_images` (origen, tamaño, color dominante, vista previa borrosa) e `image_variants` (cada WebP generado).
- Cada foto original se descarga una sola vez y queda en `server/storage/`; si Supabase está lento o caído, el sitio sigue sirviendo las fotos guardadas.
- El importador nunca pisa lo que cargamos a mano (`inspiration`, `instagram`) y borra fotos que ya no están en el sitio.
- En el navegador, `ProductImage` muestra el color y la vista previa al instante, elige el tamaño con `srcset`, reintenta dos veces, luego prueba la foto original y recién después muestra el recuadro con el nombre.

## Backend (fase 2: catálogo, búsqueda y panel de contenido)

```bash
pnpm db:sync                                # importa landiamano.com + fotos + versiones, y resume qué cambió
pnpm admin:create tu@email.com "Tu nombre"  # crea una cuenta del panel (pide la contraseña, mín. 10 caracteres)
pnpm admin:list                             # cuentas y último ingreso
pnpm admin:remove tu@email.com
```

> La base local (PGlite) solo se puede abrir en un proceso a la vez: cerrá `pnpm dev` antes de correr `db:sync` o `admin:*`.

| Endpoint | Qué hace |
|---|---|
| `GET /api/products?categoria=&artista=` | Catálogo en orden de la tienda (mismo formato que `products.json`) |
| `GET /api/products/:id` | Una pieza |
| `GET /api/artists` · `GET /api/categories` | Artistas y categorías con cantidad de piezas |
| `GET /api/search?q=` | Búsqueda sin tildes y con tolerancia a errores ("tasa" → Taza); primero las coincidencias en el nombre |
| `/api/admin/*` | Login, pendientes, inspiraciones, Instagram, fotos con error y reintentos, historial (requiere sesión) |

- **Cuentas:** el equipo de Landi (crea con `pnpm admin:create`) ve y edita todo. Cada **artista** tiene su propio acceso y solo ve y edita sus piezas (inspiración) y su perfil (Instagram y biografía); el servidor lo controla en cada pedido.
- **Invitaciones:** en el panel → Artistas → *Invitar*. Se genera un enlace único que dura 7 días y sirve una vez; se manda por WhatsApp (el botón arma el mensaje). La artista pone su email y su contraseña y entra directo. Si se olvida la contraseña, el equipo genera un enlace nuevo; *Quitar acceso* borra su cuenta y cierra sus sesiones.
- La biografía escrita en el panel reemplaza a la importada y el importador nunca la pisa. Configurá `PUBLIC_SITE_URL` en producción para que los enlaces de invitación usen el dominio real.
- **Panel:** `/admin`. Login con contraseña cifrada (scrypt), sesión de 12 h en cookie `httpOnly` + `SameSite=Strict`, bloqueo tras 5 intentos fallidos y cada cambio queda en el historial con quién y cuándo.
- **Producción:** definí `NODE_ENV=production` y, si el sitio y la API están en dominios distintos, `ALLOWED_ORIGINS=https://tu-dominio`.
- El sitio arranca con la copia de `products.json` (aparece al instante) y la reemplaza por los datos de la API; si la API no responde, sigue funcionando con la copia.

## Carrito y pedidos

Mismo recorrido que landiamano.com, con el diseño del rediseño:

1. **Agregar al carrito** (detalle de la pieza) → aviso *Se agregó al carrito* con *Ver carrito (N)*, *Seguir comprando* y *También te puede gustar*. Solo se compran online las piezas *Disponible* con precio fijo; las *Por encargo* van a WhatsApp.
2. **`/carrito`**: cantidades, *Quitar* con *Deshacer*, resumen con envío según CP, *Copiar link para compartir* (`/carrito?items=id:cantidad,…`) y *Sumá algo más*.
3. **Finalizar compra**: nombre, email, teléfono, dirección, ciudad, provincia y CP; código de descuento y notas opcionales; novedades (desmarcado); transferencia o Mercado Pago.
4. **`/pedido/:token`**: página privada del pedido. Transferencia: datos para transferir con *Copiar* y botón de WhatsApp para el comprobante. Mercado Pago: aprobado, pendiente o rechazado.

**Reglas (iguales al sitio actual, en `src/lib/pricing.ts`, compartidas por el navegador y el servidor):** transferencia 5% off automático; el código `AMOR-AL-ARTE-10` da 10% y reemplaza al 5%; CP 5000–5023 (Córdoba capital) suma $15.000 de envío y el resto queda *a coordinar*. El servidor recalcula todo con los precios de la base: nunca usa el precio que manda el navegador. Los pedidos guardan nombre y precio de cada pieza al momento de comprar.

| Endpoint | Qué hace |
|---|---|
| `POST /api/cart/quote` | Resumen con precios de la base, descuento y envío |
| `POST /api/orders` | Crea el pedido (máx. 5 por IP cada 10 min) |
| `GET /api/orders/:token` | Página privada del pedido; al volver de Mercado Pago confirma el pago con su API |
| `POST /api/payments/mercadopago/webhook` | Notificaciones de Mercado Pago (valida la firma si hay `MP_WEBHOOK_SECRET`) |
| `GET/POST /api/admin/orders…` | Pestaña *Pedidos* (equipo: todo, marcar pago recibido, cancelar) y *Mis ventas* (artista: solo sus piezas; datos del comprador cuando el pago está confirmado) |

**Configuración:** copiá `.env.example` como `.env` y completá los datos de transferencia y las credenciales de **prueba** de Mercado Pago (`MP_ACCESS_TOKEN=TEST-…`). `.env` nunca se sube a GitHub. Sin credenciales, Mercado Pago aparece como *todavía no disponible*. En tu computadora el webhook no llega: el pago se confirma cuando Mercado Pago te devuelve a la página del pedido.

## Creadores

Misma información que [landiamano.com/creadores](https://landiamano.com/creadores) y el perfil de cada artista, con el diseño del rediseño:

1. **`/creadores`**: búsqueda por nombre o marca, filtros por categoría y una tarjeta por creador (retrato, marca, categoría, bio y cantidad de piezas). Al pasar el cursor aparecen tres de sus piezas.
2. **`/creadores/:slug`**: retrato, nombre, marca, categoría, *Nuevo* o su puntaje, Instagram y "Creadora en Landi desde…"; *Su historia* y *Técnicas*; *Sus piezas* (se abren sobre el perfil, igual que en la tienda); *Reseñas de la tienda* con barras por estrellas; *Otros creadores*.
3. **Ver su perfil** desde "Sobre el artista" en cada pieza; *Creadores* en el menú y en el pie.

**Importador:** `pnpm db:sync` ahora lee también `/creadores` y cada perfil (marca, categoría, bio, técnicas y "en Landi desde"). Entran creadores que todavía no tienen piezas. Si alguien deja de aparecer en el sitio actual, se oculta (no se borra). Lo que se edita en el panel (bio, marca, técnicas, Instagram) nunca se pisa.

**Reseñas:** solo de compradores. Aparecen en la página del pedido cuando el pago está confirmado, una por artista del pedido. Se publican cuando el equipo las aprueba en la pestaña *Reseñas*; cada artista ve las suyas en *Mis reseñas*.

| Endpoint | Qué hace |
|---|---|
| `GET /api/creators` | Creadores activos (con piezas primero) |
| `GET /api/creators/:slug` | Perfil, piezas, reseñas publicadas y conteo por estrellas |
| `POST /api/orders/:token/reviews` | Reseña desde la página del pedido (solo pedidos pagados, artistas del pedido, una vez) |
| `GET /api/admin/reviews` · `POST /api/admin/reviews/:id/status` | Pestaña *Reseñas*: el equipo publica o no publica; la artista solo lee |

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
- **Mi cuenta**, Día de la Madre, Privacidad.
- **Postulación** → `/auth?mode=signup&next=/workspace/postulacion` (el mismo destino que hoy).
- **Encargar por WhatsApp** → mismo número y mensaje que hoy.

## Contenido pendiente

Los campos con `TODO: confirm with artist` en `products.json` se muestran como placeholders punteados:

- `inspiration` — "Lo que inspiró esta pieza" (las 43 piezas).
- `artist.instagram` — usuario sin @ (los 10 artistas).
