import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

const bodyKind = {
  // Wykres: bez przewijania, żeby dymek nie wywoływał paska i nie przesuwał wykresu.
  chart: 'px-4 pb-3',
  list: 'overflow-y-auto px-4 pb-3',
  table: 'scroll-area',
}

// Karta raportu. Gdy obszar treści ma co najmniej 70rem (@desk), karta wypełnia swoją komórkę
// siatki, a treść dopasowuje się do wysokości. Na węższym obszarze wysokość wyznacza bodyClassName.
export function ChartCard({
  title,
  description,
  children,
  className = '',
  bodyClassName = 'h-64',
  kind = 'chart',
}: {
  title: string
  description: string
  children: ReactNode
  className?: string
  bodyClassName?: string
  kind?: keyof typeof bodyKind
}) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col rounded-md border border-line bg-surface @desk:min-h-0 ${className}`}
    >
      <div className="shrink-0 px-4 pt-2.5">
        <h2 className="font-display text-base leading-tight text-ink">{title}</h2>
        <p className="mt-0.5 text-xs text-ink-muted">{description}</p>
      </div>
      <div className={`relative mt-1.5 min-w-0 @desk:h-auto @desk:min-h-0 @desk:grow ${bodyClassName}`}>
        <div className={`h-full @desk:absolute @desk:inset-0 ${bodyKind[kind]}`}>
          {children}
        </div>
      </div>
    </section>
  )
}

// Wykresy przyjmują wymiary w pikselach, a interfejs skaluje się przez rem.
export function useRem(): number {
  const read = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const [rem, setRem] = useState(read)

  useEffect(() => {
    const update = () => setRem(read())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  return rem
}

// Tekst w dymku zawsze ciemny: jasny kolor serii (np. potwierdzone) był nieczytelny na białym tle.
export const chartTooltipItemStyle = { color: 'var(--color-ink)' }

export const chartTooltipStyle = {
  backgroundColor: 'var(--color-surface)',
  border: '1px solid var(--color-line)',
  borderRadius: '0.375rem',
  color: 'var(--color-ink)',
  fontSize: '0.8125rem',
}

const compact = new Intl.NumberFormat('pl-PL', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

export const compactPLN = (value: number) => `${compact.format(value)} zł`
