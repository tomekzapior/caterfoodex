import type { RecipeStatus, UnitType } from './types.ts'

// PostgreSQL numeric zaokrągla połówki od zera. Liczymy na liczbach
// całkowitych, żeby nie gubić połówek przy dzieleniu i sumowaniu.
function divideRounded(value: bigint, divisor: bigint): bigint {
  if (value < 0n) return -divideRounded(-value, divisor)
  return (value + divisor / 2n) / divisor
}

function scaled(value: number, scale: number): bigint {
  const [mantissa, exponent = '0'] = value.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const digits = BigInt(whole + fraction)
  const shift = scale + Number(exponent) - fraction.length
  return shift >= 0 ? digits * 10n ** BigInt(shift) : divideRounded(digits, 10n ** BigInt(-shift))
}

export function round2(n: number): number {
  return Number(scaled(n, 2)) / 100
}

export function round4(n: number): number {
  return Number(scaled(n, 4)) / 10_000
}

export function dishFoodCostFromRecipe(rows: { quantity: number; price: number }[]): number {
  const sum = rows.reduce((acc, row) => acc + scaled(row.quantity, 4) * scaled(row.price, 4), 0n)
  return Number(divideRounded(sum, 10_000n)) / 10_000
}

export function foodCostUnit(foodCost: number, yieldQty: number, portionQty: number): number {
  if (yieldQty <= 0) return 0
  // Jak private.portion_price: iloraz do 16 miejsc, koszt porcji do 4.
  const factor = 10n ** 15n
  const perUnit = divideRounded(scaled(foodCost, 4) * factor, scaled(yieldQty, 3))
  return Number(divideRounded(perUnit * scaled(portionQty, 3), factor)) / 10_000
}

export function autoSellingPrice(fcUnit: number, targetFcPct: number): number {
  if (targetFcPct <= 0) return 0
  return Number(divideRounded(scaled(fcUnit, 4) * 100n, scaled(targetFcPct, 2))) / 100
}

export function sumMoney(values: number[]): number {
  return Number(values.reduce((acc, value) => acc + scaled(value, 2), 0n)) / 100
}

export function averageMoney(total: number, count: number): number {
  return count > 0 ? Number(divideRounded(scaled(total, 2), BigInt(count))) / 100 : 0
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
  let cost = 0n
  let sales = 0n
  for (const item of items) {
    const quantity = scaled(item.quantity, 2)
    cost += quantity * scaled(item.food_cost_unit, 4)
    sales += quantity * scaled(item.selling_price_unit, 2)
  }
  const costCents = divideRounded(cost, 10_000n)
  const salesCents = divideRounded(sales, 100n)
  const totalCents = salesCents + scaled(deliveryPrice, 2)
  const foodCost = Number(costCents) / 100
  const itemsRevenue = Number(salesCents) / 100
  const total = Number(totalCents) / 100
  const margin = Number(totalCents - costCents) / 100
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

// Grupowanie również dla czterech cyfr. W ES2022 opcja ma jeszcze typ boolean.
const grouping = { useGrouping: 'always' as unknown as boolean }
const plnFormat = new Intl.NumberFormat('pl-PL', {
  ...grouping,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const qtyFormat = new Intl.NumberFormat('pl-PL', { ...grouping, maximumFractionDigits: 4 })
const pctFormat = new Intl.NumberFormat('pl-PL', { ...grouping, maximumFractionDigits: 1 })

// Polska odmiana po liczebniku: plural(22, 'gość', 'goście', 'gości') daje „goście”, plural(5, 'danie', 'dania', 'dań') daje „dań”.
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n)
  if (abs === 1) return one
  const lastTwo = abs % 100
  const last = abs % 10
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many
}

const countFormat = new Intl.NumberFormat('pl-PL', {
  maximumFractionDigits: 0,
  ...grouping,
})

// Liczności z odstępem tysięcy: 1 948, nie 1948.
export function formatCount(n: number): string {
  return countFormat.format(n)
}

export function formatPLN(n: number): string {
  return `${plnFormat.format(n)} zł`
}

// Karty KPI: kwoty w pełnych złotych, bez groszy.
export function formatPLN0(n: number): string {
  return `${formatCount(n)} zł`
}

export function formatPct0(n: number): string {
  return `${formatCount(n)}%`
}

export function formatQuantity(n: number): string {
  return qtyFormat.format(n)
}

export function formatQty(n: number, unit: UnitType): string {
  return `${formatQuantity(n)} ${unitLabel(unit)}`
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
  return Number(divideRounded(scaled(net, 2) * scaled(100 + vatPct, 2), 10_000n)) / 100
}
