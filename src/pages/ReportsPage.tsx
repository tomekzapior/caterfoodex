import { LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ReportKpiGrid } from '../components/reports/ReportKpiGrid'
import { ReportMonthView } from '../components/reports/ReportMonthView'
import { ReportPeriodPicker } from '../components/reports/ReportPeriodPicker'
import type { ReportPeriodMode } from '../components/reports/ReportPeriodPicker'
import { ReportYearView } from '../components/reports/ReportYearView'
import {
  buildMonthlyStatusSeries,
  buildPipeline,
  calculateMetrics,
  getMonthPeriod,
  getYearPeriod,
  rankClients,
  rankDishes,
  revenueByCategory,
  warsawDate,
} from '../lib/analytics'
import { fetchCategories, fetchDishesWithRecipes, fetchOrdersWithItems } from '../lib/api'
import type { Category, DishWithRecipe, OrderWithItems } from '../lib/types'

// Bieżący rok i miesiąc według czasu polskiego, tak jak w bazie i u asystenta.
const today = warsawDate()
const reportingStatuses = new Set(['confirmed', 'done'])

export function ReportsPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [dishes, setDishes] = useState<DishWithRecipe[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<ReportPeriodMode>('year')
  const [year, setYear] = useState(today.year)
  const [month, setMonth] = useState(today.monthIndex)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [orderRows, dishRows, categoryRows] = await Promise.all([
        fetchOrdersWithItems(),
        fetchDishesWithRecipes(),
        fetchCategories(),
      ])
      setOrders(orderRows)
      setDishes(dishRows)
      setCategories(categoryRows)
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Nie udało się wczytać danych raportu',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Lista lat i miesięcy pokazuje tylko okresy, w których są potwierdzone albo zrealizowane zamówienia.
  const reportingMonths = useMemo(() => {
    const byYear = new Map<number, Set<number>>()
    for (const order of orders) {
      if (!reportingStatuses.has(order.status)) continue
      const orderYear = Number(order.event_date.slice(0, 4))
      const orderMonth = Number(order.event_date.slice(5, 7)) - 1
      if (!Number.isFinite(orderYear) || !Number.isFinite(orderMonth)) continue
      const months = byYear.get(orderYear) ?? new Set<number>()
      months.add(orderMonth)
      byYear.set(orderYear, months)
    }
    return byYear
  }, [orders])

  const years = useMemo(() => {
    const values = [...reportingMonths.keys()]
    return (values.length > 0 ? values : [today.year]).sort(
      (left, right) => right - left,
    )
  }, [reportingMonths])

  const activeYear = years.includes(year) ? year : years[0]

  const months = useMemo(
    () => [...(reportingMonths.get(activeYear) ?? [])].sort((left, right) => left - right),
    [activeYear, reportingMonths],
  )

  // Gdy wybranego miesiąca nie ma w danym roku, raport pokazuje ostatni miesiąc z danymi
  // (w bieżącym roku: ostatni, który już się zaczął).
  const activeMonth = useMemo(() => {
    if (months.length === 0 || months.includes(month)) return month
    const started =
      activeYear === today.year
        ? months.filter((value) => value <= today.monthIndex)
        : months
    return (started.length > 0 ? started : months).at(-1) ?? month
  }, [activeYear, month, months])

  const period = useMemo(
    () =>
      mode === 'month' ? getMonthPeriod(activeYear, activeMonth) : getYearPeriod(activeYear),
    [activeMonth, activeYear, mode],
  )
  const metrics = useMemo(() => calculateMetrics(orders, period), [orders, period])
  const pipeline = useMemo(() => buildPipeline(orders, period), [orders, period])
  const clients = useMemo(() => rankClients(orders, period, 5), [orders, period])
  const topDishes = useMemo(() => rankDishes(orders, period, 5), [orders, period])
  const yearSeries = useMemo(() => buildMonthlyStatusSeries(orders, activeYear), [orders, activeYear])

  const dishCategoryById = useMemo(() => {
    const categoryById = new Map(categories.map((category) => [category.id, category]))
    return new Map(
      dishes.map((dish) => {
        const category = categoryById.get(dish.category_id)
        return [
          dish.id,
          {
            categoryId: dish.category_id,
            name: category?.name ?? 'Inne',
            color: category?.color ?? null,
          },
        ]
      }),
    )
  }, [categories, dishes])

  const categoryRevenue = useMemo(
    () => revenueByCategory(orders, period, dishCategoryById),
    [orders, period, dishCategoryById],
  )

  const monthOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          reportingStatuses.has(order.status) &&
          order.event_date >= period.start &&
          order.event_date < period.endExclusive,
      ),
    [orders, period],
  )

  const guestCount = useMemo(
    () => monthOrders.reduce((sum, order) => sum + (order.guest_count ?? 0), 0),
    [monthOrders],
  )

  return (
    <section
      aria-labelledby="page-title"
      className="@desk:flex @desk:h-[calc(100dvh-3.5rem)] @desk:min-h-[40rem] @desk:flex-col"
    >
      <PageHeader
        actions={
          <ReportPeriodPicker
            mode={mode}
            month={activeMonth}
            months={months}
            onModeChange={setMode}
            onMonthChange={setMonth}
            onYearChange={setYear}
            year={activeYear}
            years={years}
          />
        }
        description="Przychód, marża i food cost z potwierdzonych i zrealizowanych zamówień."
        mobile={
          <ReportPeriodPicker
            compact
            mode={mode}
            month={activeMonth}
            months={months}
            onModeChange={setMode}
            onMonthChange={setMonth}
            onYearChange={setYear}
            year={activeYear}
            years={years}
          />
        }
        title="Raport"
      />

      {loading ? (
        <div
          aria-busy="true"
          className="mt-12 flex items-center justify-center gap-3 text-sm text-ink-muted"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-pine" />
          Liczenie wyników
        </div>
      ) : error ? (
        <div
          className="mt-8 flex flex-col items-start gap-3 rounded-sm bg-brick-tint px-4 py-3"
          role="alert"
        >
          <p className="text-sm text-brick-text">{error}</p>
          <Button onClick={() => void load()}>Spróbuj ponownie</Button>
        </div>
      ) : metrics.orderCount === 0 ? (
        <EmptyState
          action={
            mode === 'month' ? (
              <Button onClick={() => setMode('year')} variant="primary">
                Pokaż cały rok
              </Button>
            ) : undefined
          }
          description="W tym okresie nie ma potwierdzonych ani zrealizowanych zamówień. Wybierz inny miesiąc albo przełącz na cały rok."
          title="Brak wyników w tym okresie"
        />
      ) : (
        <>
          <ReportKpiGrid guestCount={guestCount} metrics={metrics} pipeline={pipeline} />
          {mode === 'year' ? (
            <ReportYearView
              categories={categoryRevenue}
              clients={clients}
              series={yearSeries}
              year={activeYear}
              yearFoodCostPct={metrics.foodCostPct}
              yearMarginPct={metrics.marginPct}
            />
          ) : (
            <ReportMonthView
              clients={clients}
              dishes={topDishes}
              onOpenOrder={(orderId) => navigate(`/zamowienia?zamowienie=${orderId}`)}
              orders={monthOrders}
            />
          )}
        </>
      )}
    </section>
  )
}
