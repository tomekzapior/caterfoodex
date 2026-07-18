export type MetricTone = 'neutral' | 'positive' | 'negative' | 'warning'

const toneClasses: Record<MetricTone, string> = {
  neutral: 'text-ink-muted',
  positive: 'text-olive-text',
  negative: 'text-brick-text',
  warning: 'text-amber-text',
}

export function KpiCard({
  label,
  value,
  detail,
  detailTone = 'neutral',
  comparison,
  comparisonTone = 'neutral',
}: {
  label: string
  value: string
  detail: string
  detailTone?: MetricTone
  comparison: string
  comparisonTone?: MetricTone
}) {
  return (
    <article className="flex h-full flex-col rounded-md border border-line bg-surface p-4 shadow-[0_1px_3px_oklch(0.25_0.015_50/0.05)]">
      <p className="text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold leading-tight tracking-tight tabular-nums text-ink 2xl:text-3xl">
        {value}
      </p>
      <p className={`mb-3 mt-1.5 text-xs ${toneClasses[detailTone]}`}>{detail}</p>
      <p
        className={`mt-auto border-t border-line pt-2.5 text-xs tabular-nums ${toneClasses[comparisonTone]}`}
      >
        {comparison}
      </p>
    </article>
  )
}
