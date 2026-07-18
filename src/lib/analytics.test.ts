import { describe, expect, it } from 'vitest'
import {
  buildMonthlyStatusSeries,
  buildPipeline,
  calculateMetrics,
  getMonthPeriod,
  getYearPeriod,
  percentageChange,
  rankClients,
} from './analytics'
import type { OrderStatus, OrderWithItems } from './types'

let counter = 0

function makeOrder(overrides: {
  status: OrderStatus
  event_date: string
  client?: string
  quantity?: number
  foodCostUnit?: number
  sellingUnit?: number
  delivery?: number
}): OrderWithItems {
  counter += 1
  const id = `order-${counter}`
  return {
    id,
    order_number: `CF-TEST-${String(counter).padStart(3, '0')}`,
    client_id: overrides.client ?? 'client-a',
    client_name: overrides.client ?? 'Klient A',
    event_date: overrides.event_date,
    event_time: null,
    guest_count: 20,
    target_fc_pct: 30,
    delivery_price: overrides.delivery ?? 0,
    status: overrides.status,
    notes: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    quoted_at: null,
    confirmed_at: null,
    done_at: null,
    cancelled_at: null,
    items: [
      {
        id: `${id}-item`,
        order_id: id,
        dish_id: 'dish-1',
        dish_name: 'Danie testowe',
        quantity: overrides.quantity ?? 10,
        portion_qty: 0.3,
        food_cost_unit: overrides.foodCostUnit ?? 6,
        selling_price_unit: overrides.sellingUnit ?? 20,
        manual_price_unit: null,
        notes: null,
      },
    ],
  }
}

describe('okresy raportowe', () => {
  it('miesiąc i rok mają wyłączny koniec', () => {
    expect(getMonthPeriod(2026, 0)).toEqual({ start: '2026-01-01', endExclusive: '2026-02-01' })
    expect(getYearPeriod(2026)).toEqual({ start: '2026-01-01', endExclusive: '2027-01-01' })
  })
})

describe('calculateMetrics', () => {
  it('liczy wskaźniki tylko z potwierdzonych i zrealizowanych', () => {
    const orders = [
      makeOrder({ status: 'done', event_date: '2026-03-10', quantity: 10 }),
      makeOrder({ status: 'confirmed', event_date: '2026-03-20', quantity: 20, delivery: 100 }),
      makeOrder({ status: 'draft', event_date: '2026-03-25', quantity: 999 }),
      makeOrder({ status: 'cancelled', event_date: '2026-03-26', quantity: 999 }),
      makeOrder({ status: 'done', event_date: '2026-04-01', quantity: 999 }),
    ]
    const metrics = calculateMetrics(orders, getMonthPeriod(2026, 2))

    expect(metrics.orderCount).toBe(2)
    // pozycje: 30 porcji x 20 zł = 600; dostawa 100 => przychód 700
    expect(metrics.itemsRevenue).toBe(600)
    expect(metrics.revenue).toBe(700)
    expect(metrics.foodCost).toBe(180)
    // FC% liczone od pozycji (bez dostawy): 180/600
    expect(metrics.foodCostPct).toBeCloseTo(30, 5)
    // marża od pełnego przychodu: (700-180)/700
    expect(metrics.marginPct).toBeCloseTo((520 / 700) * 100, 5)
  })
})

describe('buildMonthlyStatusSeries', () => {
  it('rozbija przychód na zrealizowane i potwierdzone per miesiąc', () => {
    const orders = [
      makeOrder({ status: 'done', event_date: '2026-05-05', quantity: 10 }),
      makeOrder({ status: 'confirmed', event_date: '2026-05-15', quantity: 5 }),
      makeOrder({ status: 'done', event_date: '2026-06-01', quantity: 1 }),
    ]
    const series = buildMonthlyStatusSeries(orders, 2026)
    const may = series[4]
    const june = series[5]

    expect(may.doneRevenue).toBe(200)
    expect(may.confirmedRevenue).toBe(100)
    expect(may.orderCount).toBe(2)
    expect(june.doneRevenue).toBe(20)
    expect(series[0].orderCount).toBe(0)
  })
})

describe('rankClients i pipeline', () => {
  it('sumuje przychód per klient i sortuje malejąco', () => {
    const orders = [
      makeOrder({ status: 'done', event_date: '2026-02-01', client: 'Beta', quantity: 5 }),
      makeOrder({ status: 'done', event_date: '2026-02-02', client: 'Alfa', quantity: 30 }),
      makeOrder({ status: 'done', event_date: '2026-02-03', client: 'Beta', quantity: 10 }),
    ]
    const ranked = rankClients(orders, getYearPeriod(2026), 5)

    expect(ranked[0].clientName).toBe('Alfa')
    expect(ranked[0].revenue).toBe(600)
    expect(ranked[1].clientName).toBe('Beta')
    expect(ranked[1].orderCount).toBe(2)
  })

  it('pipeline zlicza statusy w okresie', () => {
    const orders = [
      makeOrder({ status: 'draft', event_date: '2026-02-01' }),
      makeOrder({ status: 'quoted', event_date: '2026-02-02' }),
      makeOrder({ status: 'quoted', event_date: '2026-02-03' }),
    ]
    const pipeline = buildPipeline(orders, getYearPeriod(2026))
    const quoted = pipeline.find((item) => item.status === 'quoted')

    expect(quoted?.count).toBe(2)
    expect(quoted?.value).toBe(400)
  })
})

describe('percentageChange', () => {
  it('liczy zmianę względem poprzedniego okresu', () => {
    expect(percentageChange(110, 100)).toBeCloseTo(10, 5)
    expect(percentageChange(90, 100)).toBeCloseTo(-10, 5)
    expect(percentageChange(0, 0)).toBe(0)
    expect(percentageChange(50, 0)).toBeNull()
  })
})
