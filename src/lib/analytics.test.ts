import { describe, expect, it } from 'vitest'
import {
  buildDailySeries,
  getCurrentMonthPeriod,
  getPreviousMonthPeriod,
  getUpcomingOrders,
  warsawDate,
  buildMonthlyStatusSeries,
  buildPipeline,
  calculateMetrics,
  getMonthPeriod,
  getYearPeriod,
  percentageChange,
  rankClients,
} from './analytics'
import { buildOfferSummary, formatNip, getOfferTotals } from './offer'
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

describe('wspólne daty i kwoty', () => {
  it('liczy miesiące i terminy po północy w Warszawie', () => {
    const now = new Date('2026-12-31T23:01:00Z')
    expect(warsawDate(now)).toEqual({ today: '2027-01-01', year: 2027, monthIndex: 0 })
    expect(warsawDate(new Date('2026-07-31T22:01:00Z')).today).toBe('2026-08-01')
    expect(getCurrentMonthPeriod(now)).toEqual(getMonthPeriod(2027, 0))
    expect(getPreviousMonthPeriod(now)).toEqual(getMonthPeriod(2026, 11))
    const events = ['2026-12-31', '2027-01-01'].map((event_date) => makeOrder({ status: 'confirmed', event_date }))
    expect(getUpcomingOrders(events, now)).toEqual([events[1]])
    expect(buildDailySeries([], 2024, 1).at(-1)?.date).toBe('2024-02-29')
  })

  it('liczy średnią i marżę po zaokrągleniu każdego zamówienia', () => {
    const first = makeOrder({ status: 'done', event_date: '2026-05-01', quantity: 1, sellingUnit: 10.07, foodCostUnit: 1.005 })
    const second = makeOrder({ status: 'confirmed', event_date: '2026-05-02', quantity: 1, sellingUnit: 10.08, foodCostUnit: 1.005 })
    expect(calculateMetrics([first, second], getYearPeriod(2026))).toMatchObject({
      revenue: 20.15, averageOrderValue: 10.08, foodCost: 2.02, margin: 18.13,
    })
  })

  it('stosuje wspólny format NIP-u i te same kwoty w ofercie oraz schowku', () => {
    expect(formatNip('0492127544')).toBe('049-212-75-44')
    const order = makeOrder({ status: 'quoted', event_date: '2026-01-01', quantity: 100, sellingUnit: 11.77, delivery: 1.5 })
    expect(getOfferTotals(order)).toMatchObject({ total: 1178.5 })
    expect(getOfferTotals(order, 'gross')).toEqual({
      total: 1272.85, netTotal: 1178.5, itemsTotal: 1271, delivery: 1.85, vatAmount: 94.35,
    })
    expect(buildOfferSummary(order, null, 'gross').replace(/\s/g, ' ')).toContain('Razem brutto: 1 272,85 zł')
  })
})
