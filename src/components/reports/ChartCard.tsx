import type { ReactNode } from 'react'

export function ChartCard({
  title,
  description,
  children,
  className = '',
  bodyClassName = 'mt-5 h-72 min-w-0',
}: {
  title: string
  description: string
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section
      aria-label={title}
      className={`min-w-0 rounded-md border border-line bg-surface p-4 sm:p-5 ${className}`}
    >
      <div>
        <h2 className="font-display text-lg text-ink">{title}</h2>
        <p className="mt-1 text-xs text-ink-muted">{description}</p>
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export const chartTooltipStyle = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-line)',
  borderRadius: '6px',
  color: 'var(--color-ink)',
  fontSize: '13px',
}

const compact = new Intl.NumberFormat('pl-PL', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

export const compactPLN = (value: number) => `${compact.format(value)} zł`
