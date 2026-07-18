import { LoaderCircle, Plus, UserPlus } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  buildPipeline,
  calculateMetrics,
  getCurrentMonthPeriod,
  getPreviousMonthPeriod,
  getUpcomingOrders,
  percentageChange,
} from '../lib/analytics'
import { fcLevel, formatPct0, formatPLN0 } from '../lib/calc'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { KpiCard } from '../components/metrics/KpiCard'
import type { MetricTone } from '../components/metrics/KpiCard'
import { PipelineSummary } from '../components/metrics/PipelineSummary'
import { UpcomingEvents } from '../components/metrics/UpcomingEvents'
import { useDashboardData } from '../components/metrics/useDashboardData'
import { PageHeader } from '../components/PageHeader'

interface ComparisonCopy {
  text: string
  tone: MetricTone
}

const signedPercentFormatter = new Intl.NumberFormat('pl-PL', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
  signDisplay: 'always',
})

const integerFormatter = new Intl.NumberFormat('pl-PL', {
  maximumFractionDigits: 0,
})

const actionLinkBase =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 focus-visible:ring-offset-bg md:h-9 md:min-h-0'

function monthLabel(reference: Date): string {
  const label = new Intl.DateTimeFormat('pl-PL', {
    month: 'long',
    year: 'numeric',
  }).format(reference)
  return label.charAt(0).toLocaleUpperCase('pl-PL') + label.slice(1)
}

function percentComparison(
  current: number,
  previous: number,
  hasPreviousData: boolean,
  lowerIsBetter = false,
): ComparisonCopy {
  if (!hasPreviousData) {
    return { text: 'Brak danych w poprzednim miesiącu', tone: 'neutral' }
  }

  const change = percentageChange(current, previous)
  if (change == null) {
    return { text: 'Nowy wynik względem poprzedniego miesiąca', tone: 'positive' }
  }

  const isNeutral = Math.abs(change) < 0.05
  const isPositive = lowerIsBetter ? change < 0 : change > 0

  return {
    text: `vs poprzedni miesiąc: ${signedPercentFormatter.format(change)}%`,
    tone: isNeutral ? 'neutral' : isPositive ? 'positive' : 'negative',
  }
}

function pointComparison(
  current: number,
  previous: number,
  hasPreviousData: boolean,
): ComparisonCopy {
  if (!hasPreviousData) {
    return { text: 'Brak danych w poprzednim miesiącu', tone: 'neutral' }
  }

  const change = current - previous
  return {
    text: `vs poprzedni miesiąc: ${signedPercentFormatter.format(change)} pp`,
    tone: Math.abs(change) < 0.05 ? 'neutral' : change < 0 ? 'positive' : 'negative',
  }
}

export function DashboardPage() {
  const { orders, loading, error, refetch } = useDashboardData()
  const reference = useMemo(() => new Date(), [])
  const currentPeriod = useMemo(() => getCurrentMonthPeriod(reference), [reference])
  const previousPeriod = useMemo(() => getPreviousMonthPeriod(reference), [reference])
  const current = useMemo(
    () => calculateMetrics(orders, currentPeriod),
    [currentPeriod, orders],
  )
  const previous = useMemo(
    () => calculateMetrics(orders, previousPeriod),
    [orders, previousPeriod],
  )
  const pipeline = useMemo(() => buildPipeline(orders, currentPeriod), [currentPeriod, orders])
  const upcoming = useMemo(() => getUpcomingOrders(orders, reference, 4), [orders, reference])

  const revenueComparison = percentComparison(
    current.revenue,
    previous.revenue,
    previous.orderCount > 0,
  )
  const marginComparison = percentComparison(
    current.margin,
    previous.margin,
    previous.orderCount > 0,
  )
  const foodCostComparison = pointComparison(
    current.foodCostPct,
    previous.foodCostPct,
    previous.orderCount > 0,
  )
  const countComparison = percentComparison(
    current.orderCount,
    previous.orderCount,
    previous.orderCount > 0,
  )
  const foodCostLevel = fcLevel(current.foodCostPct)
  const foodCostDetail =
    foodCostLevel === 'good'
      ? { text: 'Dobry poziom · bez dostawy', tone: 'positive' as const }
      : foodCostLevel === 'ok'
        ? { text: 'Do obserwacji · bez dostawy', tone: 'warning' as const }
        : { text: 'Wysoki koszt · bez dostawy', tone: 'negative' as const }

  return (
    <section
      aria-labelledby="page-title"
      className="lg:flex lg:h-[calc(100dvh-4rem)] lg:min-h-0 lg:flex-col 2xl:h-[calc(100dvh-6rem)]"
    >
      <PageHeader
        actions={
          <>
            <Link
              className={`${actionLinkBase} border border-line bg-surface text-ink hover:bg-sunken`}
              to="/klienci?new=1"
            >
              <UserPlus aria-hidden="true" className="size-4" />
              Nowy klient
            </Link>
            <Link
              className={`${actionLinkBase} bg-copper text-[oklch(0.98_0.005_85)] hover:bg-copper-deep`}
              to="/zamowienia?new=1"
            >
              <Plus aria-hidden="true" className="size-4" />
              Nowe zamówienie
            </Link>
          </>
        }
        description="Przegląd bieżącego miesiąca: wyniki, pipeline i najbliższe eventy."
        title="Dashboard"
      />

      {loading ? (
        <div className="mt-12 flex items-center justify-center gap-3 text-sm text-ink-muted" role="status">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
          Wczytywanie wyników
        </div>
      ) : error ? (
        <div
          className="mt-8 flex flex-col items-start gap-3 rounded-sm bg-brick-tint px-4 py-3"
          role="alert"
        >
          <p className="text-sm text-brick-text">{error}</p>
          <Button onClick={() => void refetch()}>Spróbuj ponownie</Button>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          description="Dashboard liczy się z zamówień. Po pierwszej wycenie pokaże wynik miesiąca, pipeline i najbliższe eventy."
          title="Brak danych do podsumowania"
        />
      ) : (
        <>
          <section aria-labelledby="monthly-results-heading" className="mt-6 lg:shrink-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg text-ink" id="monthly-results-heading">
                Wynik miesiąca
              </h2>
              <p className="text-xs text-ink-muted">{monthLabel(reference)} · według daty eventu</p>
            </div>

            {current.orderCount === 0 ? (
              <div className="mt-4 rounded-md border border-line bg-surface px-6 py-8 text-center">
                <p className="font-display text-lg text-ink">Brak zamkniętych wyników w tym miesiącu</p>
                <p className="mx-auto mt-2 max-w-[52ch] text-sm text-ink-muted">
                  KPI obejmują wyłącznie potwierdzone i zrealizowane eventy. Szkice i wyceny
                  pozostają widoczne w pipeline poniżej.
                </p>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" role="list">
                <div role="listitem">
                  <KpiCard
                    comparison={revenueComparison.text}
                    comparisonTone={revenueComparison.tone}
                    detail="Kwoty netto z dostawą"
                    label="Przychód"
                    value={formatPLN0(current.revenue)}
                  />
                </div>
                <div role="listitem">
                  <KpiCard
                    comparison={marginComparison.text}
                    comparisonTone={marginComparison.tone}
                    detail={`${formatPct0(current.marginPct)} przychodu`}
                    detailTone={current.margin >= 0 ? 'positive' : 'negative'}
                    label="Marża"
                    value={formatPLN0(current.margin)}
                  />
                </div>
                <div role="listitem">
                  <KpiCard
                    comparison={foodCostComparison.text}
                    comparisonTone={foodCostComparison.tone}
                    detail={foodCostDetail.text}
                    detailTone={foodCostDetail.tone}
                    label="Food cost"
                    value={formatPct0(current.foodCostPct)}
                  />
                </div>
                <div role="listitem">
                  <KpiCard
                    comparison={countComparison.text}
                    comparisonTone={countComparison.tone}
                    detail="Potwierdzone i zrealizowane"
                    label="Liczba zamówień"
                    value={integerFormatter.format(current.orderCount)}
                  />
                </div>
              </div>
            )}
          </section>

          <div className="mt-5 grid items-start gap-4 lg:min-h-0 lg:flex-1 lg:items-stretch xl:grid-cols-[minmax(0,1.35fr)_minmax(22rem,0.85fr)]">
            <UpcomingEvents orders={upcoming} />
            <PipelineSummary metrics={pipeline} />
          </div>
        </>
      )}
    </section>
  )
}
