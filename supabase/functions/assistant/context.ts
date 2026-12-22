import {
  type AnalyticsOrder, type AnalyticsMetrics, buildMonthlySeries, buildPipeline,
  calculateMetrics, getUpcomingOrders, getYearPeriod, rankClients, rankDishes, revenueByCategory, warsawDate,
} from '../../../src/lib/analytics.ts'
import { readNumber } from '../../../src/lib/numbers.ts'
import { orderTotals, round2 } from '../../../src/lib/calc.ts'
import type { Client, Dish, Order } from '../../../src/lib/types.ts'

type AssistantOrder = AnalyticsOrder & Pick<Order, 'order_number' | 'guest_count'>
type NumericFields<T, K extends keyof T> = Omit<T, K> & { [P in K]: number | string }
type OrderRow = NumericFields<Omit<AssistantOrder, 'items'>, 'delivery_price'> & {
  items: NumericFields<AssistantOrder['items'][number], 'quantity' | 'food_cost_unit' | 'selling_price_unit'>[]
}
type AssistantDish = Pick<Dish, 'id' | 'name' | 'category_id' | 'is_active'> & {
  category: { name: string } | null
}

export interface AssistantData {
  orders: OrderRow[]
  clients: Pick<Client, 'name'>[]
  dishes: AssistantDish[]
}

function normalize(order: OrderRow): AssistantOrder {
  return {
    ...order,
    delivery_price: readNumber(order.delivery_price),
    items: order.items.map((item) => ({
      ...item,
      quantity: readNumber(item.quantity),
      food_cost_unit: readNumber(item.food_cost_unit),
      selling_price_unit: readNumber(item.selling_price_unit),
    })),
  }
}

// Oprócz pominięcia kolumn kontaktowych usuń typowe adresy i numery wpisane w tekst.
export function redactContacts(value: string) {
  return value
    .replace(/(?<!\S)[^\s@]+\s*@\s*[^\s@]+/gu, '[e-mail]')
    .replace(/(?<!\d)(?:\+|00)?(?:\d[\s().-]*){8,14}\d(?!\d)/gu, '[telefon]')
    .replace(/\s+/gu, ' ').trim()
}

// Sumy idą do modelu już zaokrąglone, bo model ucina grosze zamiast je zaokrąglać.
const zl = (value: number) => Math.sign(value) * Math.round(Math.abs(value))
const pct = (value: number) => Math.round(value * 10) / 10

function metrics(m: AnalyticsMetrics) {
  return {
    zamówienia: m.orderCount, przychód: zl(m.revenue), surowce: zl(m.foodCost),
    foodCostPct: pct(m.foodCostPct), marżaPct: pct(m.marginPct), marża: zl(m.margin),
  }
}

function orderRow(order: AssistantOrder) {
  const totals = orderTotals(order.items, order.delivery_price)
  const time = order.event_time ? ' ' + order.event_time.slice(0, 5) : ''
  return [
    order.order_number, order.event_date + time, redactContacts(order.client_name),
    order.status, order.guest_count, totals.total, totals.foodCost, round2(totals.fcPct),
  ]
}

const maxChars = 60_000

export function buildContext(data: AssistantData, now = new Date()) {
  const { today, year } = warsawDate(now)
  const orders = data.orders.map(normalize).sort((a, b) => b.event_date.localeCompare(a.event_date))
  const categories = new Map(data.dishes.map((dish) => [dish.id, {
    categoryId: dish.category_id, name: redactContacts(dish.category?.name ?? 'Inne'), color: null,
  }]))
  const reports = [year - 1, year].map((rok) => {
    const period = getYearPeriod(rok)
    return {
      rok, razem: metrics(calculateMetrics(orders, period)),
      miesiące: buildMonthlySeries(orders, rok).map((m) => ({ miesiąc: m.key, ...metrics(m) })),
      klienci: rankClients(orders, period, Infinity)
        .map((c) => [redactContacts(c.clientName), zl(c.revenue), c.orderCount]),
      dania: rankDishes(orders, period, Infinity)
        .map((d) => [redactContacts(d.dishName), zl(d.revenue), d.quantity]),
      kategorie: revenueByCategory(orders, period, categories).map((c) => [c.name, zl(c.revenue)]),
    }
  })

  const summary = {
    dziś: today, strefa: 'Europe/Warsaw', kwoty: 'zł netto',
    raporty: reports,
    zasady: 'Raporty wg terminu, tylko confirmed i done. Przychód i marża z dostawą. Food cost % oraz przychód dań i kategorii bez dostawy.',
    kolumny: {
      klienci: 'nazwa, przychód, liczba zamówień', dania: 'nazwa, przychód, ilość',
      kategorie: 'nazwa, przychód', menu: 'aktywne danie, kategoria',
      zamówienia: 'numer, termin, klient, status, goście, wartość, koszt surowców, food cost %',
    },
    spisKlientów: data.clients.map((c) => redactContacts(c.name)),
    menu: data.dishes.filter((d) => d.is_active)
      .map((d) => [redactContacts(d.name), categories.get(d.id)?.name]),
    wTokuWszystkieTerminy: buildPipeline(orders, { start: '0001-01-01', endExclusive: '9999-12-31' })
      .filter((p) => p.status === 'draft' || p.status === 'quoted'),
    najbliższe: getUpcomingOrders(orders, now, 10).map(orderRow),
    zamówienia: orders.map(orderRow),
    zakresZamówień: 'wszystkie terminy',
    niepełneListy: false,
  }
  const size = () => JSON.stringify({ summary }).length
  let length = size()
  if (length > maxChars) {
    // Bieżący miesiąc, 12 poprzednich i wszystkie przyszłe terminy.
    const since = (year - 1) + today.slice(4, 7) + '-01'
    summary.zakresZamówień = 'od ' + since
    const recent = orders.filter((o) => o.event_date >= since)
    summary.zamówienia = recent.map(orderRow)
    summary.niepełneListy = true
    length = size()
  }

  // W skrajnym przypadku zachowaj sumy i całe wiersze zamiast ucinać JSON.
  let excess = length - maxChars
  if (excess > 0) {
    const lists = [
      summary.spisKlientów, ...reports.map((r) => r.dania), summary.menu,
      ...reports.map((r) => r.klienci), summary.zamówienia,
    ]
    for (const list of lists) {
      while (list.length && excess > 0) excess -= JSON.stringify(list.pop()).length
    }
  }
  return { summary }
}
