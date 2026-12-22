import {
  DELIVERY_VAT_PCT,
  formatQuantity,
  formatNip,
  formatPLN,
  orderTotals,
  plural,
  sumMoney,
  grossFromNet,
  ITEMS_VAT_PCT,
  round2,
} from './calc'
import type { Client, OrderItem, OrderWithItems } from './types'

// Tryb kwot na dokumencie oferty. Baza trzyma wyłącznie netto; brutto liczone przy prezentacji
// (menu: VAT 8%, dostawa: VAT 23%).
export type OfferAmountMode = 'net' | 'gross'

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export { formatNip }
export const formatOfferQuantity = formatQuantity

export interface OfferTotals {
  itemsTotal: number
  delivery: number
  total: number
  netTotal: number
  vatAmount: number
}

export function offerItemUnitPrice(item: OrderItem, mode: OfferAmountMode = 'net'): number {
  return mode === 'gross'
    ? grossFromNet(item.selling_price_unit, ITEMS_VAT_PCT)
    : item.selling_price_unit
}

export function offerItemTotal(item: OrderItem, mode: OfferAmountMode = 'net'): number {
  return round2(item.quantity * offerItemUnitPrice(item, mode))
}

export function getOfferTotals(
  order: OrderWithItems,
  mode: OfferAmountMode = 'net',
): OfferTotals {
  const { itemsRevenue: itemsNet, total: netTotal } = orderTotals(order.items, order.delivery_price)
  const deliveryNet = round2(order.delivery_price)

  if (mode === 'net') {
    return { itemsTotal: itemsNet, delivery: deliveryNet, total: netTotal, netTotal, vatAmount: 0 }
  }

  const itemsGross = sumMoney(order.items.map((item) => offerItemTotal(item, 'gross')))
  const deliveryGross = grossFromNet(deliveryNet, DELIVERY_VAT_PCT)
  const total = sumMoney([itemsGross, deliveryGross])

  return {
    itemsTotal: itemsGross,
    delivery: deliveryGross,
    total,
    netTotal,
    vatAmount: sumMoney([total, -netTotal]),
  }
}

export function formatOfferDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date)
}

export function formatOfferTime(value: string | null): string | null {
  if (!value) return null

  const [hours, minutes] = value.split(':')
  return hours && minutes ? `${hours}:${minutes}` : value
}

export function buildOfferSummary(
  order: OrderWithItems,
  client: Client | null,
  mode: OfferAmountMode = 'net',
): string {
  const totals = getOfferTotals(order, mode)
  const kind = mode === 'gross' ? 'brutto' : 'netto'
  const time = formatOfferTime(order.event_time)
  const lines = [
    'CaterFoodex',
    `Oferta cateringowa ${order.order_number}`,
    '',
    `Klient: ${order.client_name}`,
  ]

  if (client?.nip) lines.push(`NIP: ${formatNip(client.nip)}`)
  if (client?.address) lines.push(`Adres: ${client.address}`)

  lines.push(
    `Termin: ${formatOfferDate(order.event_date)}${time ? `, godz. ${time}` : ''}`,
    `Liczba gości: ${order.guest_count ? formatOfferQuantity(order.guest_count) : 'do ustalenia'}`,
    '',
    'Menu:',
  )

  order.items.forEach((item, index) => {
    lines.push(
      `${index + 1}. ${item.dish_name} - ${formatOfferQuantity(item.quantity)} ${plural(item.quantity, 'porcja', 'porcje', 'porcji')} × ${formatPLN(offerItemUnitPrice(item, mode))} = ${formatPLN(offerItemTotal(item, mode))}`,
    )
  })

  lines.push('', `Menu ${kind}: ${formatPLN(totals.itemsTotal)}`)
  if (totals.delivery > 0) lines.push(`Dostawa ${kind}: ${formatPLN(totals.delivery)}`)
  if (mode === 'gross') {
    lines.push(
      `Razem netto: ${formatPLN(totals.netTotal)}`,
      `VAT (menu 8%, dostawa 23%): ${formatPLN(totals.vatAmount)}`,
    )
  }
  lines.push(`Razem ${kind}: ${formatPLN(totals.total)}`)

  return lines.join('\n')
}
