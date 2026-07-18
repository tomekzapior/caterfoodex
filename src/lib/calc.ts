import type { RecipeStatus, UnitType } from './types'

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000
}

export function dishFoodCostFromRecipe(rows: { quantity: number; price: number }[]): number {
  return rows.reduce((sum, row) => sum + row.quantity * row.price, 0)
}

export function foodCostUnit(foodCost: number, yieldQty: number, portionQty: number): number {
  if (yieldQty <= 0) return 0
  return round4((foodCost / yieldQty) * portionQty)
}

export function autoSellingPrice(fcUnit: number, targetFcPct: number): number {
  if (targetFcPct <= 0) return 0
  return round2(fcUnit / (targetFcPct / 100))
}

export function orderTotals(
  items: { quantity: number; food_cost_unit: number; selling_price_unit: number }[],
  deliveryPrice: number,
): {
  foodCost: number
  itemsRevenue: number
  margin: number
  marginPct: number
  fcPct: number
  total: number
} {
  const foodCost = round2(
    items.reduce((sum, item) => sum + item.quantity * item.food_cost_unit, 0),
  )
  const itemsRevenue = round2(
    items.reduce((sum, item) => sum + item.quantity * item.selling_price_unit, 0),
  )
  const total = round2(itemsRevenue + deliveryPrice)
  const margin = round2(total - foodCost)
  const marginPct = total > 0 ? (margin / total) * 100 : 0
  const fcPct = itemsRevenue > 0 ? (foodCost / itemsRevenue) * 100 : 0
  return { foodCost, itemsRevenue, margin, marginPct, fcPct, total }
}

export function normalizeNip(value: string): string {
  return value.replace(/\D/g, '')
}

export function isValidNip(value: string): boolean {
  const nip = normalizeNip(value)
  if (!/^\d{10}$/.test(nip) || /^(\d)\1{9}$/.test(nip)) return false

  const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7]
  const checksum = weights.reduce((sum, weight, index) => sum + Number(nip[index]) * weight, 0)
  const controlDigit = checksum % 11

  return controlDigit !== 10 && controlDigit === Number(nip[9])
}

export function fcLevel(fcPct: number): 'good' | 'ok' | 'high' {
  if (fcPct < 35) return 'good'
  if (fcPct <= 45) return 'ok'
  return 'high'
}

export function recipeStatus(
  recipe: { quantity: number; ingredient: { is_active: boolean } }[],
): RecipeStatus {
  if (recipe.length === 0) return 'missing'
  const broken = recipe.some((row) => row.quantity <= 0 || !row.ingredient.is_active)
  return broken ? 'incomplete' : 'complete'
}

export function unitLabel(unit: UnitType): string {
  if (unit === 'piece') return 'szt'
  if (unit === 'kilo') return 'kg'
  return 'l'
}

// useGrouping 'always': polskie CLDR nie wstawia spacji w liczbach 4-cyfrowych,
// a w tabelach kwot spacja tysięcy ma być zawsze (4 539,00, nie 4539,00).
const plnFormat = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  // 'always' jest w ES2023; typy TS w projekcie znają tylko boolean, stąd cast.
  useGrouping: 'always' as unknown as boolean,
})

const qtyFormat = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
})

const pctFormat = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})

const plnFormat0 = new Intl.NumberFormat('pl-PL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  useGrouping: 'always' as unknown as boolean,
})

export function formatPLN(n: number): string {
  return `${plnFormat.format(n)} zł`
}

// Karty KPI: kwoty w pełnych złotych, bez groszy.
export function formatPLN0(n: number): string {
  return `${plnFormat0.format(n)} zł`
}

export function formatPct0(n: number): string {
  return `${Math.round(n)}%`
}

export function formatQty(n: number, unit: UnitType): string {
  return `${qtyFormat.format(n)} ${unitLabel(unit)}`
}

export function formatPct(n: number): string {
  return `${pctFormat.format(n)}%`
}

export function formatNip(nip: string): string {
  const digits = normalizeNip(nip)
  if (digits.length !== 10) return nip
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`
}

// VAT tylko do prezentacji oferty brutto; baza i raporty zostają w netto (PRD 7.4).
export const ITEMS_VAT_PCT = 8
export const DELIVERY_VAT_PCT = 23

export function grossFromNet(net: number, vatPct: number): number {
  return round2(net * (1 + vatPct / 100))
}
