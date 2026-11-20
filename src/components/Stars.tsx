/** Five stars filled up to `value` (fractions allowed). */
export function Stars({ value, className = 'h-4' }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100))
  const row = (fill: string) => (
    <span className="flex gap-0.5" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${className} aspect-square`} fill={fill} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" />
        </svg>
      ))}
    </span>
  )
  return (
    <span className="relative inline-flex text-ink" role="img" aria-label={`${value.toLocaleString('es-AR')} de 5 estrellas`}>
      {row('none')}
      <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${pct}%` }}>
        {row('currentColor')}
      </span>
    </span>
  )
}
