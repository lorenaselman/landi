import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion'
import { LIVE_SITE } from '../lib/products'
import { Button, ButtonLink } from '../components/Button'
import { useReducedMotion } from '../hooks/useMedia'

const ease = [0.22, 1, 0.36, 1] as const
const asset = (path: string) => `${LIVE_SITE}/__l5e/assets-v1/${path}`
/** Same destination as every CTA on the live page: sign up, then the application form. */
const SIGNUP_URL = `${LIVE_SITE}/auth?mode=signup&next=%2Fworkspace%2Fpostulacion&from=quiero-vender`
const ars = (n: number) => '$' + Math.round(n).toLocaleString('es-AR')

function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduced ? 0 : 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.8, ease, delay }}
    >
      {children}
    </motion.div>
  )
}

const steps = [
  { title: 'Postulate', body: 'Contanos quién sos y qué hacés. Si entrás, te sumamos al grupo de artistas de Landi.' },
  { title: 'Subí una pieza desde el teléfono', body: 'Fotos, precio y un par de datos.' },
  { title: 'Revisamos y aprobamos', body: 'Cada pieza la miramos antes de publicarla. Si falta algo, te avisamos.' },
  { title: 'Publicamos y vendés', body: 'Tu pieza sale a la venta en tu tienda propia, landicreators.me/tu-nombre. Cuando se vende, te aparece en tu panel y la despachás.' },
]

const audience = [
  { title: 'Gente buscando un regalo', body: 'Los compradores entran a Landi buscando qué regalar y filtran por ocasión: cumpleaños, aniversario, mudanza, casamiento. Tu pieza aparece justo ahí.' },
  { title: 'Invertimos en traer compradores', body: 'Hacemos campañas pagas para llegar a compradores en Córdoba. Vos no ponés un peso en publicidad.' },
  { title: 'Gente que no está en Instagram', body: 'Mucha gente que compra regalos no usa Instagram. En Landi te encuentra igual.' },
]

const includes = [
  'Cobro con tarjeta y transferencia, sin que tengas que gestionar nada.',
  'Campañas para traer compradores.',
  'Panel simple para subir piezas, ver pedidos y cobros, desde el celular.',
  'Atención al comprador: si hay una duda o un problema, estamos en el medio.',
]

const showcase = [
  { cat: 'Joyería', name: 'Collar Perlas Barrocas', by: 'Clarita', price: '$ 80.000', img: asset('6219f60f-60e3-4a36-ad4a-a7c58804354c/clarita-collar.png') },
  { cat: 'Cuero', name: 'Chaleco de Cuero', by: 'Mechi', price: '$ 90.000', img: asset('ad1374a8-4ff5-4e4d-81f4-06f03c238736/mechi-chaleco.png') },
  { cat: 'Espejos', name: 'Espejo "Noche Estrellada"', by: 'Aldu', price: '$ 45.000', img: asset('f957499c-8cf2-4202-80f6-d8174a90256b/aldu-espejo.png') },
  { cat: 'Cerámica', name: 'Taza Personalizada', by: 'Gala', price: '$ 20.000', img: asset('7594355b-8f42-4d16-8d5a-eddf17f7ef5d/gala-taza.png') },
]

const curation = [
  { title: 'Hechas a mano por vos', body: 'Buscamos el trabajo de quien produce, no de quien revende.' },
  { title: 'Cuidado en cada detalle', body: 'Materiales, terminación y presentación pensados con calma.' },
  { title: 'Producción propia', body: 'Piezas propias o pequeñas series salidas de tu taller.' },
]

const faqs = [
  ['¿Cobran por publicar?', 'No. Postularte y publicar es gratis. Solo cobramos el 20% cuando vendés.'],
  ['¿Cómo y cuándo cobro?', 'Del 1 al 5 de cada mes te transferimos todo lo que vendiste el mes anterior, ya descontado el 20%.'],
  ['¿Quién hace el envío?', 'Vos despachás el pedido. Te avisamos cuando entra una venta con los datos del comprador. Las piezas se envían a todo el país.'],
  ['¿Por qué piden el mismo precio que en Instagram?', 'Porque los compradores comparan. Si en Landi la pieza está más cara, desconfían y no compran en ningún lado. El mismo precio los hace sentir seguros.'],
  ['¿Qué pasa cuando me aprueban?', 'Te damos acceso a tu panel, te sumamos al grupo de WhatsApp de artistas y te ayudamos a subir tu primera pieza.'],
  ['¿Puedo seguir vendiendo en Instagram o en mi tienda?', 'Sí. No pedimos exclusividad. Landi es un lugar más donde mostrar tu trabajo.'],
  ['¿Tengo que tener marca o local?', 'No. Podés vender por Instagram, en ferias, o estar empezando.'],
  ['¿Cuánto tarda la aprobación?', 'Revisamos cada postulación a mano. Suele tardar entre 2 y 5 días.'],
  ['¿Tengo que sacar fotos profesionales?', 'No. Con fotos del teléfono alcanza. Antes de publicar revisamos cómo se ve cada pieza y te decimos si conviene ajustar algo.'],
]

/* ───────────────────────── Application stepper ───────────────────────── */

function ApplyStepper() {
  const reduced = useReducedMotion()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [checks, setChecks] = useState<boolean[]>([false, false, false])
  const [price, setPrice] = useState(80000)
  const titles = ['Tus piezas', 'Lo que recibís', 'Tu postulación']
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [step])

  const go = (d: number) => {
    setDir(d)
    setStep((s) => Math.min(2, Math.max(0, s + d)))
  }

  return (
    <div className="glass-strong rounded-[28px] border border-line p-6 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.25)] sm:p-10" id="postulacion">
      <div className="flex items-center justify-between gap-4">
        <p className="eyebrow">Mi próximo paso</p>
        <p className="text-sm text-muted" aria-live="polite">
          Paso {step + 1} de 3
        </p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-1.5" aria-hidden>
        {titles.map((t, i) => (
          <div key={t}>
            <div className="h-1 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full rounded-full bg-accent" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.5, ease }} />
            </div>
            <p className={`mt-2 hidden text-xs sm:block ${i === step ? 'text-ink' : 'text-muted'}`}>{t}</p>
          </div>
        ))}
      </div>

      <div className="relative mt-8 min-h-[300px] overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: reduced ? 0 : dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduced ? 0 : dir * -40 }}
            transition={{ duration: 0.4, ease }}
          >
            {step === 0 && (
              <fieldset>
                <legend>
                  <h3 ref={headingRef} tabIndex={-1} className="font-display text-3xl font-light outline-none">Qué piezas entran a Landi</h3>
                </legend>
                <div className="mt-6 grid gap-3">
                  {curation.map((c, i) => (
                    <label key={c.title} className={`flex cursor-pointer gap-4 rounded-2xl border p-4 transition-colors ${checks[i] ? 'border-accent bg-accent/5' : 'border-line hover:border-ink/40'}`}>
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={checks[i]}
                        onChange={() => setChecks((xs) => xs.map((x, j) => (j === i ? !x : x)))}
                      />
                      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${checks[i] ? 'border-accent bg-accent text-on-accent' : 'border-ink/30'}`}>
                        {checks[i] && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden><path d="M5 12l5 5 9-10" /></svg>
                        )}
                      </span>
                      <span>
                        <span className="block font-medium">{c.title}</span>
                        <span className="mt-0.5 block text-sm text-muted">{c.body}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-4 text-sm text-muted">Si tenés dudas, postulate igual. Te respondemos.</p>
              </fieldset>
            )}

            {step === 1 && (
              <div>
                <h3 ref={headingRef} tabIndex={-1} className="font-display text-3xl font-light outline-none">Lo que recibís</h3>
                <label htmlFor="precio" className="mt-8 block text-sm text-muted">Vendés una pieza a</label>
                <div className="mt-1 flex items-baseline gap-2 font-display text-5xl font-light">
                  <output htmlFor="precio">{ars(price)}</output>
                </div>
                <input
                  id="precio"
                  type="range"
                  min={5000}
                  max={300000}
                  step={5000}
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="mt-4 w-full accent-[rgb(var(--accent))]"
                />
                <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
                  <div className="flex justify-between py-3">
                    <dt className="text-muted">Comisión Landi (20%)</dt>
                    <dd>{ars(price * 0.2)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between py-3">
                    <dt className="font-medium">Recibís</dt>
                    <dd className="font-display text-2xl text-accent">{ars(price * 0.8)}</dd>
                  </div>
                </dl>
              </div>
            )}

            {step === 2 && (
              <div>
                <h3 ref={headingRef} tabIndex={-1} className="font-display text-3xl font-light outline-none">Tu próxima pieza puede estar en Landi.</h3>
                <p className="mt-4 max-w-md leading-relaxed text-muted">
                  Contanos quién sos y qué hacés. Creás tu cuenta y completás la postulación. Revisamos cada postulación a mano. Suele tardar entre 2 y 5 días.
                </p>
                <ul className="mt-6 space-y-2 text-sm">
                  {['Gratis para empezar', '20% solo cuando vendés', 'Comunidad de artistas'].map((x) => (
                    <li key={x} className="flex items-center gap-3">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                      {x}
                    </li>
                  ))}
                </ul>
                <ButtonLink href={SIGNUP_URL} className="mt-8 w-full sm:w-auto">
                  Empezar mi postulación
                </ButtonLink>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-6">
        <Button variant="ghost" onClick={() => go(-1)} disabled={step === 0} className="px-2">
          Atrás
        </Button>
        {step < 2 && (
          <Button onClick={() => go(1)}>
            Siguiente
          </Button>
        )}
      </div>
    </div>
  )
}

/* ───────────────────────── How it works (scroll-linked) ───────────────────────── */

function HowItWorks() {
  const ref = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  const scaleY = useTransform(scrollYProgress, [0, 1], [0, 1])

  return (
    <section className="container-x mt-40 grid gap-12 lg:grid-cols-[1fr_1.3fr]">
      <Reveal>
        <p className="eyebrow">Cómo funciona</p>
        <h2 className="mt-4 font-display text-5xl font-light leading-[1.02] md:text-6xl">Sumarte a Landi es simple</h2>
        <ButtonLink href={SIGNUP_URL} className="mt-10">Empezar mi postulación</ButtonLink>
      </Reveal>
      <ol ref={ref} className="relative space-y-14 pl-14">
        <div className="absolute bottom-2 left-[19px] top-2 w-px bg-line" aria-hidden />
        <motion.div className="absolute left-[19px] top-2 h-[calc(100%-1rem)] w-px origin-top bg-accent" style={{ scaleY }} aria-hidden />
        {steps.map((s, i) => (
          <Reveal key={s.title} delay={i * 0.05}>
            <li className="relative">
              <span className="absolute -left-14 top-0 grid h-10 w-10 place-items-center glass-strong rounded-full border border-line font-display text-sm">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="font-display text-2xl">{s.title}</h3>
              <p className="mt-2 max-w-md leading-relaxed text-muted">{s.body}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}

/* ───────────────────────── Page ───────────────────────── */

export default function SellPage() {
  const reduced = useReducedMotion()
  const heroRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const imgY = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 90])
  const [faqOpen, setFaqOpen] = useState<number | null>(0)

  useEffect(() => {
    document.title = 'Vendé tus piezas hechas a mano | Landi Córdoba'
  }, [])

  return (
    <div className="pb-10">
      {/* Hero */}
      <section ref={heroRef} className="container-x grid items-center gap-12 pt-32 md:pt-44 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
            Para artistas de Córdoba
          </motion.p>
          <h1 className="mt-6 font-display text-[clamp(2.8rem,7.5vw,6.5rem)] font-light leading-[0.95]">
            {['Tu emprendimiento,', 'ahora en Landi'].map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.08em]">
                <motion.span
                  className={`block ${i === 1 ? 'text-accent' : ''}`}
                  initial={{ y: reduced ? 0 : '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, ease, delay: 0.1 + i * 0.1 }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <Reveal delay={0.35}>
            <p className="mt-8 max-w-md text-lg leading-relaxed text-muted">
              Publicás gratis y te acercamos gente que busca regalos. Solo cobramos si vendés.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <ButtonLink href="#postulacion">Publicar gratis</ButtonLink>
            </div>
            <p className="mt-4 text-xs text-muted">Gratis para empezar · 20% solo cuando vendés · Comunidad de artistas</p>
          </Reveal>
        </div>
        <motion.div style={{ y: imgY }} className="relative">
          <motion.img
            src={asset('005b84d7-bb6a-4cb3-ad11-be512c4c28d5/seller-laptop-landi.png')}
            alt="Tienda de Landi abierta en una notebook"
            className="aspect-[4/3] w-full rounded-[28px] object-cover"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, ease }}
          />
          <motion.div
            className="absolute -bottom-6 left-4 max-w-[260px] glass-strong rounded-2xl border border-line p-4 shadow-xl sm:left-[-24px]"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease, delay: 0.6 }}
          >
            <p className="eyebrow">Mi próximo paso</p>
            <p className="mt-1 font-display text-lg leading-snug">Quiero publicar mis piezas de manera rápida.</p>
          </motion.div>
        </motion.div>
      </section>

      {/* Instagram pain */}
      <section className="container-x mt-40">
        <Reveal className="max-w-3xl">
          <h2 className="font-display text-4xl font-light leading-tight md:text-6xl">Vender por Instagram te come el día</h2>
        </Reveal>
        <div className="glass mt-12 grid divide-y divide-line overflow-hidden rounded-card border border-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {['Publicar todos los días para que el algoritmo te muestre.', "Contestar '¿precio?' por DM una y otra vez.", 'Llegar siempre a la misma gente.'].map((t, i) => (
            <Reveal key={t} delay={i * 0.08} className="p-8">
              <span className="font-display text-sm text-muted">0{i + 1}</span>
              <p className="mt-6 text-lg leading-snug">{t}</p>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-10 max-w-2xl">
          <p className="text-xl leading-relaxed">
            En Landi tus piezas están a la vista de quien busca comprar, todos los días, sin que tengas que estar encima.
          </p>
        </Reveal>
      </section>

      <HowItWorks />

      {/* Audience */}
      <section className="container-x mt-40">
        <Reveal>
          <h2 className="font-display text-4xl font-light md:text-6xl">¿Quién va a ver tus piezas?</h2>
        </Reveal>
        <div className="mt-12 grid gap-10 md:grid-cols-3">
          {audience.map((a, i) => (
            <Reveal key={a.title} delay={i * 0.08}>
              <div className="h-px w-full bg-ink/80" />
              <h3 className="mt-6 font-display text-2xl">{a.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{a.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Pricing + stepper */}
      <section className="container-x mt-40 grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <Reveal>
          <p className="eyebrow">Ejemplo</p>
          <h2 className="mt-4 font-display text-4xl font-light leading-tight md:text-5xl">Publicar es gratis. Solo cobramos cuando vendés.</h2>
          <h3 className="mt-10 font-medium">Qué incluye el 20%</h3>
          <ul className="mt-4 space-y-3">
            {includes.map((x) => (
              <li key={x} className="flex gap-3 leading-relaxed text-muted">
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                {x}
              </li>
            ))}
          </ul>
          <p className="mt-8 leading-relaxed text-muted">
            <strong className="font-medium text-ink">Cuándo cobrás:</strong> del 1 al 5 de cada mes te transferimos todo lo que vendiste el mes anterior. Cuánto tenés para cobrar lo ves en tu panel en todo momento.
          </p>
          <p className="mt-4 leading-relaxed text-muted">
            <strong className="font-medium text-ink">Mismo precio que en tu Instagram o tu tienda.</strong> Así el comprador confía en que en Landi paga lo justo. Las ventas que llegan por Landi se cierran en Landi.
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <ApplyStepper />
        </Reveal>
      </section>

      {/* Panel */}
      <section className="container-x mt-40 grid items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <h2 className="font-display text-4xl font-light md:text-6xl">Tu día arranca acá</h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
            Abrís tu panel y sabés qué hacer hoy: qué despachar, qué mejorar y cuánto vas a cobrar.
          </p>
          <p className="mt-4 text-xs text-muted">Vista de ejemplo. Algunas funciones llegan pronto.</p>
          <ButtonLink href={`${LIVE_SITE}/quiero-vender`} variant="secondary" className="mt-8">
            Ver el panel de cerca
          </ButtonLink>
        </Reveal>
        <Reveal delay={0.1}>
          <img
            src={asset('b16a0489-7243-479d-8a27-63627d40a3c3/panel-foto.webp')}
            alt="Persona en su mesa de trabajo con el panel de Landi abierto en la notebook"
            loading="lazy"
            className="aspect-[4/3] w-full rounded-[28px] object-cover"
          />
        </Reveal>
      </section>

      {/* Vitrina */}
      <section className="container-x mt-40">
        <Reveal className="max-w-2xl">
          <p className="eyebrow">Vitrina</p>
          <h2 className="mt-4 font-display text-4xl font-light md:text-6xl">Así ven tus piezas los compradores</h2>
          <p className="mt-6 text-lg leading-relaxed text-muted">Cada pieza se sube con fotos, precio y su propia historia. Se hace en minutos, desde el celular.</p>
        </Reveal>
        <div className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-6">
          {showcase.map((s, i) => (
            <Reveal key={s.name} delay={i * 0.07} className={i % 2 ? 'md:mt-16' : ''}>
              <figure className="group">
                <div className="overflow-hidden rounded-card bg-line/60">
                  <img src={s.img} alt={`${s.name} por ${s.by}`} loading="lazy" className="aspect-[3/4] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                </div>
                <figcaption className="mt-3">
                  <p className="eyebrow">{s.cat}</p>
                  <p className="mt-1 font-medium">{s.name}</p>
                  <p className="text-sm text-muted">por {s.by} · {s.price}</p>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted">Piezas reales publicadas por artistas en Landi.</p>
      </section>

      {/* People + community */}
      <section className="container-x mt-40 grid gap-16 lg:grid-cols-2">
        <Reveal>
          <h2 className="font-display text-4xl font-light md:text-5xl">Quiénes hacen Landi</h2>
          <figure className="mt-10">
            <img src={asset('ebe6fa12-8976-41c3-9405-c2eff12db83d/giovanna-gala.webp')} alt="Giovanna, ceramista de GALA, acomodando tazas en su taller" loading="lazy" className="aspect-[4/5] w-full rounded-[28px] object-cover" />
            <figcaption className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
              <span>Giovanna · Cerámica · GALA</span>
              <a href={`${LIVE_SITE}/creador/giovanna`} className="text-sm underline underline-offset-4">Ver sus piezas en Landi</a>
            </figcaption>
          </figure>
        </Reveal>
        <Reveal delay={0.1} className="lg:pt-24">
          <h2 className="font-display text-4xl font-light md:text-5xl">Entrás a una comunidad</h2>
          <p className="mt-6 text-lg leading-relaxed text-muted">
            Cuando te sumás a Landi, te agregamos al grupo de WhatsApp de artistas. Ahí compartimos novedades, fechas clave para vender y lo que le funciona a cada uno. Y se dan una mano entre ustedes.
          </p>
          <div className="mt-10 glass-strong rounded-[28px] border border-line p-5" aria-label="Ejemplo del grupo de WhatsApp">
            <div className="flex items-center gap-3 border-b border-line pb-4">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-accent font-display text-sm text-on-accent">LC</span>
              <div>
                <p className="font-medium">Landi Creators Club</p>
                <p className="text-xs text-muted">Grupo</p>
              </div>
            </div>
            <div className="space-y-3 pt-4">
              {['¡Bienvenido al grupo! Presentate y contanos qué hacés.', 'Se viene el Día de la Madre. Esta semana marquen sus piezas con esa ocasión.'].map((m, i) => (
                <motion.div
                  key={m}
                  className="max-w-[85%] rounded-2xl rounded-tl-sm bg-ink/[0.06] px-4 py-3"
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, ease, delay: 0.3 + i * 0.6 }}
                >
                  <p className="text-xs font-medium text-accent">Cande de Landi</p>
                  <p className="mt-1 text-sm">{m}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* Team */}
      <section className="container-x mt-40">
        <Reveal className="max-w-2xl">
          <h2 className="font-display text-4xl font-light md:text-6xl">Quiénes estamos detrás</h2>
          <p className="mt-6 text-lg leading-relaxed text-muted">
            Somos un equipo que ama el trabajo hecho a mano y viene del mundo del producto y la tecnología. Armamos Landi para que vender lo que hacés no dependa del algoritmo.
          </p>
        </Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <figure>
              <img src={asset('371bbf4c-c427-4055-a435-4e1a90b08b0d/equipo-landi.webp')} alt="El equipo de Landi frente a una pantalla con el logo de Landi" loading="lazy" className="aspect-[16/10] w-full rounded-[28px] object-cover" />
              <figcaption className="mt-3 text-sm text-muted">El equipo de Landi presentando el proyecto en IE Business School, Madrid.</figcaption>
            </figure>
          </Reveal>
          <Reveal delay={0.1}>
            <figure>
              <img src={asset('c3f45202-f5bb-4d8a-a1cd-b0fd63b43790/cande-presentando.webp')} alt="Candelaria presentando Landi frente a una pantalla en un aula" loading="lazy" className="aspect-[4/5] w-full rounded-[28px] object-cover md:aspect-auto md:h-[calc(100%-2rem)]" />
              <figcaption className="mt-3 text-sm text-muted">Cande, Co-Founder de Landi</figcaption>
            </figure>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section className="container-x mt-40 grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <p className="eyebrow">Preguntas frecuentes</p>
          <h2 className="mt-4 font-display text-4xl font-light md:text-5xl">Lo que suelen preguntarnos</h2>
        </Reveal>
        <div className="border-t border-line">
          {faqs.map(([q, a], i) => {
            const open = faqOpen === i
            return (
              <div key={q} className="border-b border-line">
                <h3>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`faq-${i}`}
                    onClick={() => setFaqOpen(open ? null : i)}
                    className="flex w-full items-center justify-between gap-6 py-6 text-left font-sans text-lg"
                  >
                    {q}
                    <motion.span animate={{ rotate: open ? 45 : 0 }} transition={{ duration: 0.3, ease }} className="text-2xl font-light leading-none" aria-hidden>
                      +
                    </motion.span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      id={`faq-${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.35, ease }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-xl pb-6 leading-relaxed text-muted">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </section>

      {/* Final CTA */}
      <section className="container-x mt-40">
        <Reveal className="rounded-[32px] bg-ink px-6 py-20 text-center text-bg md:py-28">
          <h2 className="mx-auto max-w-3xl font-display text-4xl font-light leading-tight md:text-6xl">Tu próxima pieza puede estar en Landi.</h2>
          <p className="mx-auto mt-6 max-w-md text-bg/70">Postulate hoy. Publicar es gratis y solo cobramos si vendés.</p>
          <a href={SIGNUP_URL} className="mt-10 inline-flex min-h-12 items-center rounded-full bg-bg px-7 font-medium text-ink transition-transform duration-300 hover:scale-[1.03] active:scale-[0.97]">
            Sumarme ahora
          </a>
        </Reveal>
      </section>
    </div>
  )
}
