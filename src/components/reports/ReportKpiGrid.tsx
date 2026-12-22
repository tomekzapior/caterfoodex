import type { AnalyticsMetrics, PipelineMetric } from '../../lib/analytics'
import { fcLevel, formatPct0, formatPLN0 } from '../../lib/calc'

const fcTone = {
  good: { className: 'text-olive-text', label: 'dobry poziom' },
  ok: { className: 'text-amber-text', label: 'do obserwacji' },
  high: { className: 'text-brick-text', label: 'wysoki' },
}

const countFormat = new Intl.NumberFormat('pl-PL', {
  // 'always' jest w ES2023; typy TS w projekcie znają tylko boolean, stąd cast.
  useGrouping: 'always' as unknown as boolean,
})

function Kpi({
  label,
  value,
  detail,
  detailClassName = 'text-ink-muted',
}: {
  label: string
  value: string
  detail: string
  detailClassName?: string
}) {
  return (
    <div className="min-w-0 bg-surface px-4 py-2">
      <dt className="truncate text-xs font-medium text-ink-muted">{label}</dt>
      <dd className="mt-0.5">
        <span className="block text-lg font-semibold leading-tight tracking-tight tabular-nums text-ink">
          {value}
        </span>
        <span className={`block truncate text-xs tabular-nums ${detailClassName}`}>{detail}</span>
      </dd>
    </div>
  )
}

// Pasek ośmiu wskaźników w jednym wierszu, żeby cały raport mieścił się na ekranie.
export function ReportKpiGrid({
  metrics,
  pipeline,
  guestCount,
}: {
  metrics: AnalyticsMetrics
  pipeline: PipelineMetric[]
  guestCount: number
}) {
  const tone = fcTone[fcLevel(metrics.foodCostPct)]
  const inProgress = pipeline.filter((item) => item.status === 'draft' || item.status === 'quoted')
  const inProgressCount = inProgress.reduce((sum, item) => sum + item.count, 0)
  const inProgressValue = inProgress.reduce((sum, item) => sum + item.value, 0)

  return (
    <dl className="mt-4 grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line @duo:grid-cols-4 @desk:grid-cols-8">
      <Kpi detail="netto z dostawą" label="Przychód" value={formatPLN0(metrics.revenue)} />
      <Kpi
        detail={`${formatPct0(metrics.marginPct)} przychodu`}
        detailClassName={metrics.margin < 0 ? 'text-brick-text' : 'text-ink-muted'}
        label="Marża"
        value={formatPLN0(metrics.margin)}
      />
      <Kpi
        detail={tone.label}
        detailClassName={tone.className}
        label="Food cost"
        value={formatPct0(metrics.foodCostPct)}
      />
      <Kpi detail="według zamówień" label="Koszt surowców" value={formatPLN0(metrics.foodCost)} />
      <Kpi
        detail="liczone do wyniku"
        label="Zamówienia"
        value={countFormat.format(metrics.orderCount)}
      />
      <Kpi
        detail="na zamówienie"
        label="Średnia wartość"
        value={formatPLN0(metrics.averageOrderValue)}
      />
      <Kpi detail="łącznie" label="Goście" value={countFormat.format(guestCount)} />
      <Kpi
        detail={`szkice i wyceny: ${countFormat.format(inProgressCount)}`}
        label="Oferty w toku"
        value={formatPLN0(inProgressValue)}
      />
    </dl>
  )
}
