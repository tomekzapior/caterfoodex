import { averageMoney, orderTotals, sumMoney } from './calc.ts'
import type { Order, OrderItem, OrderStatus } from './types.ts'

// Pola wspólne dla raportów aplikacji i zapytania asystenta.
export type AnalyticsOrder = Pick<
  Order, 'event_date' | 'event_time' | 'status' | 'client_id' | 'client_name' | 'delivery_price'
> & {
  items: Pick<
    OrderItem, 'dish_id' | 'dish_name' | 'quantity' | 'selling_price_unit' | 'food_cost_unit'
  >[]
}

export interface AnalyticsPeriod {
  start: string
  endExclusive: string
}

export interface AnalyticsMetrics {
  revenue: number
  itemsRevenue: number
  foodCost: number
  margin: number
  marginPct: number
  foodCostPct: number
  orderCount: number
  averageOrderValue: number
}

export interface MonthlyMetricPoint extends AnalyticsMetrics {
  month: number
  key: string
  label: string
}

export interface DailyMetricPoint extends AnalyticsMetrics {
  date: string
  key: string
  label: string
}

export interface RankedClient {
  clientId: string
  clientName: string
  revenue: number
  orderCount: number
}

export interface RankedDish {
  dishId: string
  dishName: string
  revenue: number
  quantity: number
}

export interface PipelineMetric {
  status: Exclude<OrderStatus, 'cancelled'>
  count: number
  value: number
}

const reportingStatuses = new Set<OrderStatus>(['confirmed', 'done'])
const pipelineStatuses: PipelineMetric['status'][] = ['draft', 'quoted', 'confirmed', 'done']
const upcomingStatuses = new Set<OrderStatus>(['draft', 'quoted', 'confirmed'])

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

const warsaw = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' })

export function warsawDate(reference = new Date()) {
  const today = warsaw.format(reference)
  return { today, year: Number(today.slice(0, 4)), monthIndex: Number(today.slice(5, 7)) - 1 }
}

function calendarDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

function isInPeriod(order: AnalyticsOrder, period: AnalyticsPeriod): boolean {
  return order.event_date >= period.start && order.event_date < period.endExclusive
}

function reportingOrders(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
): AnalyticsOrder[] {
  return orders.filter(
    (order) => reportingStatuses.has(order.status) && isInPeriod(order, period),
  )
}

function orderBreakdown(order: AnalyticsOrder) {
  return orderTotals(order.items, order.delivery_price)
}

export function getMonthPeriod(year: number, monthIndex: number): AnalyticsPeriod {
  return {
    start: calendarDate(year, monthIndex, 1),
    endExclusive: calendarDate(year, monthIndex + 1, 1),
  }
}

export function getCurrentMonthPeriod(reference = new Date()): AnalyticsPeriod {
  const { year, monthIndex } = warsawDate(reference)
  return getMonthPeriod(year, monthIndex)
}

export function getPreviousMonthPeriod(reference = new Date()): AnalyticsPeriod {
  const { year, monthIndex } = warsawDate(reference)
  return getMonthPeriod(year, monthIndex - 1)
}

export function getYearPeriod(year: number): AnalyticsPeriod {
  return {
    start: `${year}-01-01`,
    endExclusive: `${year + 1}-01-01`,
  }
}

export function getOrderValue(order: AnalyticsOrder): number {
  return orderBreakdown(order).total
}

export function calculateMetrics(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
): AnalyticsMetrics {
  const eligibleOrders = reportingOrders(orders, period)
  const totals = eligibleOrders.map(orderBreakdown)
  const revenue = sumMoney(totals.map((order) => order.total))
  const itemsRevenue = sumMoney(totals.map((order) => order.itemsRevenue))
  const foodCost = sumMoney(totals.map((order) => order.foodCost))
  const margin = sumMoney([revenue, -foodCost])

  return {
    revenue,
    itemsRevenue,
    foodCost,
    margin,
    marginPct: revenue > 0 ? (margin / revenue) * 100 : 0,
    foodCostPct: itemsRevenue > 0 ? (foodCost / itemsRevenue) * 100 : 0,
    orderCount: eligibleOrders.length,
    averageOrderValue: averageMoney(revenue, eligibleOrders.length),
  }
}

export function percentageChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

export function buildMonthlySeries(
  orders: AnalyticsOrder[],
  year: number,
): MonthlyMetricPoint[] {
  return Array.from({ length: 12 }, (_, month) => {
    const metrics = calculateMetrics(orders, getMonthPeriod(year, month))
    const date = new Date(year, month, 1)

    return {
      month,
      key: `${year}-${pad(month + 1)}`,
      label: new Intl.DateTimeFormat('pl-PL', { month: 'short' }).format(date),
      ...metrics,
    }
  })
}

export function buildDailySeries(
  orders: AnalyticsOrder[],
  year: number,
  monthIndex: number,
): DailyMetricPoint[] {
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()

  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1
    const date = calendarDate(year, monthIndex, day)
    const metrics = calculateMetrics(orders, {
      start: date,
      endExclusive: calendarDate(year, monthIndex, day + 1),
    })

    return {
      date,
      key: date,
      label: new Intl.DateTimeFormat('pl-PL', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'short',
      }).format(new Date(date)),
      ...metrics,
    }
  })
}

export interface MonthlyStatusPoint {
  month: number
  key: string
  label: string
  doneRevenue: number
  confirmedRevenue: number
  orderCount: number
  foodCostPct: number
  marginPct: number
}

// Serie do wykresu rocznego: zrealizowane i potwierdzone osobno (stack).
export function buildMonthlyStatusSeries(
  orders: AnalyticsOrder[],
  year: number,
): MonthlyStatusPoint[] {
  return Array.from({ length: 12 }, (_, month) => {
    const period = getMonthPeriod(year, month)
    const inPeriod = orders.filter(
      (order) => reportingStatuses.has(order.status) && isInPeriod(order, period),
    )
    const sumFor = (status: OrderStatus) =>
      sumMoney(
        inPeriod
          .filter((order) => order.status === status)
          .map(getOrderValue),
      )
    const metrics = calculateMetrics(orders, period)

    return {
      month,
      key: `${year}-${pad(month + 1)}`,
      label: new Intl.DateTimeFormat('pl-PL', { month: 'short' }).format(new Date(year, month, 1)),
      doneRevenue: sumFor('done'),
      confirmedRevenue: sumFor('confirmed'),
      orderCount: metrics.orderCount,
      foodCostPct: metrics.foodCostPct,
      marginPct: metrics.marginPct,
    }
  })
}

export interface CategoryRevenue {
  categoryId: string
  name: string
  color: string | null
  revenue: number
}

// Rozkład przychodu pozycji po kategoriach menu.
export function revenueByCategory(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
  dishCategoryById: Map<string, { categoryId: string; name: string; color: string | null }>,
): CategoryRevenue[] {
  const buckets = new Map<string, CategoryRevenue>()

  reportingOrders(orders, period).forEach((order) => {
    order.items.forEach((item) => {
      const category = dishCategoryById.get(item.dish_id)
      const key = category?.categoryId ?? 'unknown'
      const current = buckets.get(key) ?? {
        categoryId: key,
        name: category?.name ?? 'Inne',
        color: category?.color ?? null,
        revenue: 0,
      }
      current.revenue = sumMoney([current.revenue, item.quantity * item.selling_price_unit])
      buckets.set(key, current)
    })
  })

  return [...buckets.values()]
    .filter((bucket) => bucket.revenue > 0)
    .sort((left, right) => right.revenue - left.revenue)
}

export function rankClients(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
  limit = 5,
): RankedClient[] {
  const clients = new Map<string, RankedClient>()

  reportingOrders(orders, period).forEach((order) => {
    const current = clients.get(order.client_id) ?? {
      clientId: order.client_id,
      clientName: order.client_name,
      revenue: 0,
      orderCount: 0,
    }
    current.revenue = sumMoney([current.revenue, getOrderValue(order)])
    current.orderCount += 1
    clients.set(order.client_id, current)
  })

  return [...clients.values()]
    .sort(
      (left, right) =>
        right.revenue - left.revenue || left.clientName.localeCompare(right.clientName, 'pl-PL'),
    )
    .slice(0, Math.max(0, limit))
}

export function rankDishes(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
  limit = 5,
): RankedDish[] {
  const dishes = new Map<string, RankedDish>()

  reportingOrders(orders, period).forEach((order) => {
    order.items.forEach((item) => {
      const snapshotKey = `${item.dish_id}\u0000${item.dish_name}`
      const current = dishes.get(snapshotKey) ?? {
        dishId: item.dish_id,
        dishName: item.dish_name,
        revenue: 0,
        quantity: 0,
      }
      current.revenue = sumMoney([current.revenue, item.quantity * item.selling_price_unit])
      current.quantity += item.quantity
      dishes.set(snapshotKey, current)
    })
  })

  return [...dishes.values()]
    .sort(
      (left, right) =>
        right.revenue - left.revenue || left.dishName.localeCompare(right.dishName, 'pl-PL'),
    )
    .slice(0, Math.max(0, limit))
}

export function buildPipeline(
  orders: AnalyticsOrder[],
  period: AnalyticsPeriod,
): PipelineMetric[] {
  return pipelineStatuses.map((status) => {
    const matchingOrders = orders.filter(
      (order) => order.status === status && isInPeriod(order, period),
    )

    return {
      status,
      count: matchingOrders.length,
      value: sumMoney(matchingOrders.map(getOrderValue)),
    }
  })
}

export function getUpcomingOrders<T extends AnalyticsOrder>(
  orders: T[],
  reference: Date = new Date(),
  limit = 5,
): T[] {
  const { today } = warsawDate(reference)

  return orders
    .filter((order) => upcomingStatuses.has(order.status) && order.event_date >= today)
    .sort((left, right) => {
      const leftKey = `${left.event_date}T${left.event_time ?? '23:59'}`
      const rightKey = `${right.event_date}T${right.event_time ?? '23:59'}`
      return leftKey.localeCompare(rightKey)
    })
    .slice(0, Math.max(0, limit))
}
