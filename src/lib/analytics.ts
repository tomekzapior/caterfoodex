import { orderTotals } from './calc'
import type { OrderStatus, OrderWithItems } from './types'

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

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function isInPeriod(order: OrderWithItems, period: AnalyticsPeriod): boolean {
  return order.event_date >= period.start && order.event_date < period.endExclusive
}

function reportingOrders(
  orders: OrderWithItems[],
  period: AnalyticsPeriod,
): OrderWithItems[] {
  return orders.filter(
    (order) => reportingStatuses.has(order.status) && isInPeriod(order, period),
  )
}

function orderBreakdown(order: OrderWithItems) {
  return orderTotals(order.items, order.delivery_price)
}

export function getMonthPeriod(year: number, monthIndex: number): AnalyticsPeriod {
  const start = new Date(year, monthIndex, 1)
  const end = new Date(year, monthIndex + 1, 1)

  return {
    start: localDateKey(start),
    endExclusive: localDateKey(end),
  }
}

export function getCurrentMonthPeriod(reference: Date = new Date()): AnalyticsPeriod {
  return getMonthPeriod(reference.getFullYear(), reference.getMonth())
}

export function getPreviousMonthPeriod(reference: Date = new Date()): AnalyticsPeriod {
  return getMonthPeriod(reference.getFullYear(), reference.getMonth() - 1)
}

export function getYearPeriod(year: number): AnalyticsPeriod {
  return {
    start: `${year}-01-01`,
    endExclusive: `${year + 1}-01-01`,
  }
}

export function getOrderValue(order: OrderWithItems): number {
  return roundMoney(orderBreakdown(order).total)
}

export function calculateMetrics(
  orders: OrderWithItems[],
  period: AnalyticsPeriod,
): AnalyticsMetrics {
  const eligibleOrders = reportingOrders(orders, period)
  const aggregate = eligibleOrders.reduce(
    (result, order) => {
      const totals = orderBreakdown(order)
      return {
        revenue: result.revenue + totals.total,
        itemsRevenue: result.itemsRevenue + totals.itemsRevenue,
        foodCost: result.foodCost + totals.foodCost,
      }
    },
    { revenue: 0, itemsRevenue: 0, foodCost: 0 },
  )

  const revenue = roundMoney(aggregate.revenue)
  const itemsRevenue = roundMoney(aggregate.itemsRevenue)
  const foodCost = roundMoney(aggregate.foodCost)
  const margin = roundMoney(revenue - foodCost)

  return {
    revenue,
    itemsRevenue,
    foodCost,
    margin,
    marginPct: revenue > 0 ? (margin / revenue) * 100 : 0,
    foodCostPct: itemsRevenue > 0 ? (foodCost / itemsRevenue) * 100 : 0,
    orderCount: eligibleOrders.length,
    averageOrderValue: eligibleOrders.length > 0 ? roundMoney(revenue / eligibleOrders.length) : 0,
  }
}

export function percentageChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

export function buildMonthlySeries(
  orders: OrderWithItems[],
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
  orders: OrderWithItems[],
  year: number,
  monthIndex: number,
): DailyMetricPoint[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()

  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1
    const start = new Date(year, monthIndex, day)
    const end = new Date(year, monthIndex, day + 1)
    const date = localDateKey(start)
    const metrics = calculateMetrics(orders, {
      start: date,
      endExclusive: localDateKey(end),
    })

    return {
      date,
      key: date,
      label: new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'short',
      }).format(start),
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

// Serie do wykresu rocznego w stylu fi-catering: zrealizowane i potwierdzone osobno (stack).
export function buildMonthlyStatusSeries(
  orders: OrderWithItems[],
  year: number,
): MonthlyStatusPoint[] {
  return Array.from({ length: 12 }, (_, month) => {
    const period = getMonthPeriod(year, month)
    const inPeriod = orders.filter(
      (order) => reportingStatuses.has(order.status) && isInPeriod(order, period),
    )
    const sumFor = (status: OrderStatus) =>
      roundMoney(
        inPeriod
          .filter((order) => order.status === status)
          .reduce((total, order) => total + orderBreakdown(order).total, 0),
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

// Rozkład przychodu pozycji po kategoriach menu (odpowiednik "per kuchnia" z fi-catering).
export function revenueByCategory(
  orders: OrderWithItems[],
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
      current.revenue += item.quantity * item.selling_price_unit
      buckets.set(key, current)
    })
  })

  return [...buckets.values()]
    .map((bucket) => ({ ...bucket, revenue: roundMoney(bucket.revenue) }))
    .filter((bucket) => bucket.revenue > 0)
    .sort((left, right) => right.revenue - left.revenue)
}

export function rankClients(
  orders: OrderWithItems[],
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
    current.revenue += orderBreakdown(order).total
    current.orderCount += 1
    clients.set(order.client_id, current)
  })

  return [...clients.values()]
    .map((client) => ({ ...client, revenue: roundMoney(client.revenue) }))
    .sort(
      (left, right) =>
        right.revenue - left.revenue || left.clientName.localeCompare(right.clientName, 'pl-PL'),
    )
    .slice(0, Math.max(0, limit))
}

export function rankDishes(
  orders: OrderWithItems[],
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
      current.revenue += item.quantity * item.selling_price_unit
      current.quantity += item.quantity
      dishes.set(snapshotKey, current)
    })
  })

  return [...dishes.values()]
    .map((dish) => ({ ...dish, revenue: roundMoney(dish.revenue) }))
    .sort(
      (left, right) =>
        right.revenue - left.revenue || left.dishName.localeCompare(right.dishName, 'pl-PL'),
    )
    .slice(0, Math.max(0, limit))
}

export function buildPipeline(
  orders: OrderWithItems[],
  period: AnalyticsPeriod,
): PipelineMetric[] {
  return pipelineStatuses.map((status) => {
    const matchingOrders = orders.filter(
      (order) => order.status === status && isInPeriod(order, period),
    )

    return {
      status,
      count: matchingOrders.length,
      value: roundMoney(
        matchingOrders.reduce((total, order) => total + orderBreakdown(order).total, 0),
      ),
    }
  })
}

export function getUpcomingOrders(
  orders: OrderWithItems[],
  reference: Date = new Date(),
  limit = 5,
): OrderWithItems[] {
  const today = localDateKey(reference)

  return orders
    .filter((order) => upcomingStatuses.has(order.status) && order.event_date >= today)
    .sort((left, right) => {
      const leftKey = `${left.event_date}T${left.event_time ?? '23:59'}`
      const rightKey = `${right.event_date}T${right.event_time ?? '23:59'}`
      return leftKey.localeCompare(rightKey)
    })
    .slice(0, Math.max(0, limit))
}
