import {
  DELIVERY_VAT_PCT,
  formatPLN,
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

const quantityFormatter = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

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
  const itemsNet = round2(
    order.items.reduce((sum, item) => sum + item.quantity * item.selling_price_unit, 0),
  )
  const deliveryNet = round2(order.delivery_price)
  const netTotal = round2(itemsNet + deliveryNet)

  if (mode === 'net') {
    return { itemsTotal: itemsNet, delivery: deliveryNet, total: netTotal, netTotal, vatAmount: 0 }
  }

  const itemsGross = round2(
    order.items.reduce((sum, item) => sum + offerItemTotal(item, 'gross'), 0),
  )
  const deliveryGross = grossFromNet(deliveryNet, DELIVERY_VAT_PCT)
  const total = round2(itemsGross + deliveryGross)

  return {
    itemsTotal: itemsGross,
    delivery: deliveryGross,
    total,
    netTotal,
    vatAmount: round2(total - netTotal),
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

export function formatOfferQuantity(value: number): string {
  return quantityFormatter.format(value)
}

export function formatNip(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 10) return value

  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`
}

function portionLabel(value: number): 'porcja' | 'porcje' | 'porcji' {
  if (!Number.isInteger(value)) return 'porcji'
  if (value === 1) return 'porcja'

  const lastDigit = Math.abs(value) % 10
  const lastTwoDigits = Math.abs(value) % 100
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)
    ? 'porcje'
    : 'porcji'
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
      `${index + 1}. ${item.dish_name} - ${formatOfferQuantity(item.quantity)} ${portionLabel(item.quantity)} × ${formatPLN(offerItemUnitPrice(item, mode))} = ${formatPLN(offerItemTotal(item, mode))}`,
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
