import type { ReactNode } from 'react'

/**
 * Nagłówek ekranu. Na komputerze tytuł z opisem i przyciski po prawej.
 * Na telefonie jeden wiersz: tytuł i ikony akcji (`mobile`), bez opisu, żeby nie zabierać góry ekranu.
 */
export function PageHeader({
  title,
  description,
  actions,
  mobile,
  hiddenOnPhone = false,
}: {
  title: string
  description?: string
  actions?: ReactNode
  mobile?: ReactNode
  // Telefon: tytuł zostaje tylko dla czytników ekranu (np. gdy wiersz zajmują zakładki), przyciski znikają.
  hiddenOnPhone?: boolean
}) {
  return (
    <header
      className={`flex items-center justify-between gap-3 lg:flex-wrap lg:items-end lg:gap-4 ${hiddenOnPhone ? 'max-lg:contents' : ''}`}
    >
      <div className={`min-w-0 ${hiddenOnPhone ? 'max-lg:sr-only' : ''}`}>
        <h1 className="truncate font-display text-xl leading-tight text-ink lg:text-2xl" id="page-title">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-sm text-ink-muted max-lg:hidden">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className={`flex items-center gap-2 ${mobile || hiddenOnPhone ? 'max-lg:hidden' : ''}`}>
          {actions}
        </div>
      ) : null}
      {mobile ? <div className="flex shrink-0 items-center gap-1.5 lg:hidden">{mobile}</div> : null}
    </header>
  )
}

type IconTone = 'plain' | 'active' | 'primary'

/** Klasa kwadratowego przycisku z samą ikoną w nagłówku na telefonie (także dla linków). */
export function headerIconClass(tone: IconTone = 'plain'): string {
  const tones: Record<IconTone, string> = {
    plain: 'border border-line bg-surface text-ink [--btn-ripple:var(--color-pine)]',
    active: 'border border-pine-line bg-pine-tint text-pine-deep [--btn-ripple:var(--color-pine)]',
    primary:
      'bg-pine text-on-pine shadow-[inset_0_1px_0_oklch(1_0_0/0.14),0_1px_2px_oklch(0.22_0.04_165/0.3)]',
  }
  return `btn relative inline-flex size-10 shrink-0 items-center justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${tones[tone]}`
}

export function HeaderIconButton({
  label,
  onClick,
  tone = 'plain',
  pressed,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  tone?: IconTone
  pressed?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className={`${headerIconClass(tone)} disabled:opacity-50`}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  )
}
