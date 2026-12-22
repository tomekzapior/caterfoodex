import { describe, expect, it } from 'vitest'
import {
  autoSellingPrice,
  dishFoodCostFromRecipe,
  formatCount,
  formatQty,
  formatPct,
  plural,
  fcLevel,
  foodCostUnit,
  formatNip,
  formatPLN,
  formatPLN0,
  grossFromNet,
  isValidNip,
  normalizeNip,
  orderTotals,
  recipeStatus,
  round2,
  round4,
} from './calc'

const flatSpaces = (value: string) => value.replace(/\s/g, ' ')

describe('kalkulacja wyceny (PRD 7.2)', () => {
  it('liczy koszt porcji z uzysku receptury', () => {
    // przykład z PRD: gulasz 54 zł / 2,7 kg, porcja 0,3 kg
    expect(foodCostUnit(54, 2.7, 0.3)).toBe(6)
  })

  it('zwraca 0 dla zerowego uzysku zamiast dzielić przez zero', () => {
    expect(foodCostUnit(54, 0, 0.3)).toBe(0)
  })

  it('liczy cenę z docelowego food cost', () => {
    expect(autoSellingPrice(6, 30)).toBe(20)
    expect(autoSellingPrice(6, 0)).toBe(0)
  })

  it('sumuje zamówienie zgodnie z przykładem z PRD', () => {
    const items = [{ quantity: 50, food_cost_unit: 6, selling_price_unit: 20 }]
    const totals = orderTotals(items, 100)

    expect(totals.foodCost).toBe(300)
    expect(totals.itemsRevenue).toBe(1000)
    expect(totals.total).toBe(1100)
    expect(totals.margin).toBe(800)
    expect(totals.fcPct).toBeCloseTo(30, 5)
    expect(totals.marginPct).toBeCloseTo((800 / 1100) * 100, 5)
  })

  it('nie dzieli przez zero przy pustym zamówieniu', () => {
    const totals = orderTotals([], 0)
    expect(totals.fcPct).toBe(0)
    expect(totals.marginPct).toBe(0)
  })

  it('klasyfikuje progi food cost: <35 dobry, 35-45 ok, >45 wysoki', () => {
    expect(fcLevel(34.9)).toBe('good')
    expect(fcLevel(35)).toBe('ok')
    expect(fcLevel(45)).toBe('ok')
    expect(fcLevel(45.1)).toBe('high')
  })

  it('zaokrągla pieniądze i koszty jednostkowe', () => {
    expect(round2(10.005)).toBe(10.01)
    expect(round4(1.00005)).toBe(1.0001)
  })
})

describe('VAT na ofercie brutto', () => {
  it('liczy brutto z netto dla stawek 8 i 23', () => {
    expect(grossFromNet(100, 8)).toBe(108)
    expect(grossFromNet(100, 23)).toBe(123)
    expect(grossFromNet(19.9, 8)).toBe(21.49)
  })
})

describe('NIP', () => {
  it('normalizuje i formatuje', () => {
    expect(normalizeNip('049-212-75-44')).toBe('0492127544')
    expect(formatNip('0492127544')).toBe('049-212-75-44')
  })

  it('waliduje sumę kontrolną', () => {
    expect(isValidNip('0492127544')).toBe(true)
    expect(isValidNip('0492127545')).toBe(false)
    expect(isValidNip('1111111111')).toBe(false)
    expect(isValidNip('123')).toBe(false)
  })
})

describe('status receptury', () => {
  const active = { is_active: true }

  it('brak składników to missing', () => {
    expect(recipeStatus([])).toBe('missing')
  })

  it('zerowa ilość albo nieaktywny surowiec to incomplete', () => {
    expect(recipeStatus([{ quantity: 0, ingredient: active }])).toBe('incomplete')
    expect(recipeStatus([{ quantity: 1, ingredient: { is_active: false } }])).toBe('incomplete')
  })

  it('dodatnie ilości aktywnych surowców to complete', () => {
    expect(
      recipeStatus([
        { quantity: 0.5, ingredient: active },
        { quantity: 2, ingredient: active },
      ]),
    ).toBe('complete')
  })
})

describe('formatowanie kwot', () => {
  it('grupuje tysiące także w liczbach czterocyfrowych', () => {
    expect(flatSpaces(formatPLN(4539))).toBe('4 539,00 zł')
    expect(flatSpaces(formatPLN0(4539.6))).toBe('4 540 zł')
    expect(flatSpaces(formatPLN0(88314.64))).toBe('88 315 zł')
  })
})

describe('zgodność z numeric w bazie', () => {
  it('zachowuje cenę 100 porcji sałatki greckiej po przeliczeniu', () => {
    const cost = foodCostUnit(63.06, 4, 0.25)
    expect(cost).toBe(3.9413)
    const price = autoSellingPrice(cost, 33.5)
    expect(price).toBe(11.77)
    const stored = { quantity: 100, selling_price_unit: price, food_cost_unit: cost }
    expect(orderTotals([stored], 0)).toMatchObject({ total: 1177, foodCost: 394.13 })
    expect(autoSellingPrice(foodCostUnit(stored.food_cost_unit, 0.25, 0.25), 33.5)).toBe(price)
  })

  it('uwzględnia okresowy iloraz dla jabłecznika', () => {
    expect(foodCostUnit(27.595, 3, 0.15)).toBe(1.3797)
  })

  it('sumuje składniki przed zaokrągleniem kosztu receptury', () => {
    expect(dishFoodCostFromRecipe([
      { quantity: 2, price: 0 },
      { quantity: 0.01, price: 0.004 },
      { quantity: 0.01, price: 0.004 },
    ])).toBe(0.0001)
  })

  it('zaokrągla połówki od zera', () => {
    expect(round2(10.075)).toBe(10.08)
    expect(round2(-10.075)).toBe(-10.08)
    expect(autoSellingPrice(1.1925, 30)).toBe(3.98)
    expect(grossFromNet(1.5, 23)).toBe(1.85)
  })

  it.each([
    ['142', 50, [2.4919, 2.6627, 4.6061, 0.7491, 10.9755, 4.6156], 1305.05],
    ['117', 50, [0.7491, 1.4562, 2.2098, 8.5984, 2.6627, 1.3931], 853.47],
    ['058', 75, [1.5516, 8.5984, 3.9413, 0.7491, 1.4562], 1222.25],
  ] as const)('liczy koszt CF-2025-%s', (_, quantity, costs, expected) => {
    const items = costs.map((food_cost_unit) => ({ food_cost_unit, quantity, selling_price_unit: 10 }))
    expect(orderTotals(items, 0).foodCost).toBe(expected)
  })

  it('grupuje i odmienia liczby', () => {
    expect(flatSpaces(formatCount(1948))).toBe('1 948')
    expect(flatSpaces(formatQty(1948.0001, 'kilo'))).toBe('1 948,0001 kg')
    expect(flatSpaces(formatPct(1948))).toBe('1 948%')
    expect([1, 12, 22].map((n) => plural(n, 'gość', 'goście', 'gości'))).toEqual(['gość', 'gości', 'goście'])
  })
})
