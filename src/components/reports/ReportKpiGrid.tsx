import {
  ClipboardList,
  Receipt,
  Send,
  ShoppingBasket,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AnalyticsMetrics, PipelineMetric } from '../../lib/analytics'
import { fcLevel, formatPct0, formatPLN0 } from '../../lib/calc'

const fcTone = {
  good: { className: 'text-olive-text', label: 'Dobry poziom' },
  ok: { className: 'text-amber-text', label: 'Do obserwacji' },
  high: { className: 'text-brick-text', label: 'Wysoki' },
}

const countFormat = new Intl.NumberFormat('pl-PL')

function Kpi({
  icon: Icon,
  label,
  value,
  detail,
  detailClassName = 'text-ink-muted',
}: {
  icon: LucideIcon
  label: string
  value: string
  detail?: string
  detailClassName?: string
}) {
  return (
    <div className="rounded-md border border-line bg-surface p-4 shadow-[0_1px_2px_oklch(0.25_0.015_50/0.06)]">
      <dt className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-ink-faint" strokeWidth={1.8} />
        <span className="truncate text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
          {label}
        </span>
      </dt>
      <dd className="mt-3 text-2xl font-semibold leading-none tracking-tight tabular-nums text-ink 2xl:text-3xl">
        {value}
      </dd>
      <p className={`mt-2 min-h-4 text-xs tabular-nums ${detailClassName}`}>{detail ?? ''}</p>
    </div>
  )
}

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
    <dl className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi
        detail="netto, z dostawą"
        icon={Wallet}
        label="Przychód"
        value={formatPLN0(metrics.revenue)}
      />
      <Kpi
        detail={`${formatPct0(metrics.marginPct)} przychodu`}
        detailClassName={metrics.margin < 0 ? 'text-brick-text' : 'text-ink-muted'}
        icon={TrendingUp}
        label="Marża"
        value={formatPLN0(metrics.margin)}
      />
      <Kpi
        detail={tone.label}
        detailClassName={tone.className}
        icon={UtensilsCrossed}
        label="Food cost"
        value={formatPct0(metrics.foodCostPct)}
      />
      <Kpi
        detail="potwierdzone i zrealizowane"
        icon={ClipboardList}
        label="Zamówienia"
        value={countFormat.format(metrics.orderCount)}
      />
      <Kpi
        detail="na zamówienie"
        icon={Receipt}
        label="Średnia wartość"
        value={formatPLN0(metrics.averageOrderValue)}
      />
      <Kpi
        detail={`${countFormat.format(inProgressCount)} ofert (szkice i wycenione)`}
        icon={Send}
        label="Pipeline w toku"
        value={formatPLN0(inProgressValue)}
      />
      <Kpi
        detail="łącznie w okresie"
        icon={Users}
        label="Goście"
        value={countFormat.format(guestCount)}
      />
      <Kpi
        detail="surowce wg receptur"
        icon={ShoppingBasket}
        label="Koszt surowców"
        value={formatPLN0(metrics.foodCost)}
      />
    </dl>
  )
}
