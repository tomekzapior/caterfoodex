import { LoaderCircle } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-pine text-on-pine shadow-[inset_0_1px_0_oklch(1_0_0/0.14),0_1px_2px_oklch(0.22_0.04_165/0.3)] hover:bg-pine-deep',
  secondary:
    'border border-line bg-surface text-ink shadow-[0_1px_2px_oklch(0.22_0.04_165/0.06)] [--btn-ripple:var(--color-pine)] hover:border-pine-line hover:bg-pine-tint hover:text-pine-deep',
  ghost:
    'text-ink-muted [--btn-ripple:var(--color-pine)] hover:bg-pine-tint hover:text-pine-deep',
  danger:
    'border border-line bg-surface text-brick-text [--btn-ripple:var(--color-brick-text)] hover:bg-brick-tint',
}

/** Klasy przycisku do użycia także na linkach, które wyglądają jak przyciski. */
export function buttonClass(variant: ButtonVariant = 'secondary', className = ''): string {
  return `btn inline-flex h-9 items-center justify-center gap-2 rounded-sm px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60 ${variantClasses[variant]} ${className}`
}

export function Button({
  variant = 'secondary',
  loading = false,
  className = '',
  children,
  disabled,
  type,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  return (
    <button
      className={buttonClass(variant, className)}
      disabled={disabled || loading}
      type={type ?? 'button'}
      {...rest}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
      {children}
    </button>
  )
}
