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
    <article className="flex h-full flex-col rounded-md border border-line bg-surface p-3 shadow-[0_1px_3px_oklch(0.25_0.015_50/0.05)] lg:p-4">
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold leading-tight tracking-tight tabular-nums text-ink lg:mt-2 lg:text-2xl">
        {value}
      </p>
      <p className={`mb-2 mt-1 text-xs lg:mb-3 lg:mt-1.5 ${toneClasses[detailTone]}`}>{detail}</p>
      <p
        className={`mt-auto border-t border-line pt-2 text-xs tabular-nums lg:pt-2.5 ${toneClasses[comparisonTone]}`}
      >
        {comparison}
      </p>
    </article>
  )
}
