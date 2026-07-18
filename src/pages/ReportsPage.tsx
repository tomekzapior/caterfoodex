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
} from '../lib/analytics'
import { fetchCategories, fetchDishesWithRecipes, fetchOrdersWithItems } from '../lib/api'
import type { Category, DishWithRecipe, OrderWithItems } from '../lib/types'

const referenceDate = new Date()
const reportingStatuses = new Set(['confirmed', 'done'])

export function ReportsPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [dishes, setDishes] = useState<DishWithRecipe[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<ReportPeriodMode>('year')
  const [year, setYear] = useState(referenceDate.getFullYear())
  const [month, setMonth] = useState(referenceDate.getMonth())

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

  const years = useMemo(() => {
    const values = orders
      .filter((order) => order.status !== 'cancelled')
      .map((order) => Number(order.event_date.slice(0, 4)))
      .filter(Number.isFinite)
    return [...new Set([referenceDate.getFullYear(), ...values])].sort(
      (left, right) => right - left,
    )
  }, [orders])

  const period = useMemo(
    () => (mode === 'month' ? getMonthPeriod(year, month) : getYearPeriod(year)),
    [mode, month, year],
  )
  const metrics = useMemo(() => calculateMetrics(orders, period), [orders, period])
  const pipeline = useMemo(() => buildPipeline(orders, period), [orders, period])
  const clients = useMemo(() => rankClients(orders, period, 5), [orders, period])
  const topDishes = useMemo(() => rankDishes(orders, period, 5), [orders, period])
  const yearSeries = useMemo(() => buildMonthlyStatusSeries(orders, year), [orders, year])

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
    <section aria-labelledby="page-title">
      <PageHeader
        actions={
          <ReportPeriodPicker
            mode={mode}
            month={month}
            onModeChange={setMode}
            onMonthChange={setMonth}
            onYearChange={setYear}
            year={year}
            years={years}
          />
        }
        description="Przychód, marża i food cost z potwierdzonych i zrealizowanych zamówień, według cen z ofert."
        title="Raport"
      />

      {loading ? (
        <div
          aria-busy="true"
          className="mt-12 flex items-center justify-center gap-3 text-sm text-ink-muted"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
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
          description="W tym okresie nie ma potwierdzonych ani zrealizowanych eventów. Wybierz inny miesiąc albo przełącz na cały rok."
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
              year={year}
              yearFoodCostPct={metrics.foodCostPct}
              yearMarginPct={metrics.marginPct}
            />
          ) : (
            <ReportMonthView
              clients={clients}
              dishes={topDishes}
              onOpenOrder={() => navigate('/zamowienia')}
              orders={monthOrders}
            />
          )}
        </>
      )}
    </section>
  )
}
