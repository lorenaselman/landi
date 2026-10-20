import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition-[transform,background-color,color,border-color] duration-300 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-110',
  secondary: 'border border-ink/80 text-ink hover:bg-ink hover:text-bg',
  ghost: 'text-ink underline-offset-4 hover:underline',
}

export const buttonClass = (variant: Variant = 'primary', className = '') =>
  `${base} ${variants[variant]} ${className}`

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />
}

export function ButtonLink({
  variant = 'primary',
  className,
  external,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; external?: boolean; children: ReactNode }) {
  return (
    <a
      className={buttonClass(variant, className)}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...props}
    >
      {children}
    </a>
  )
}
