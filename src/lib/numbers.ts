// Skala i zakres kolumn przed konwersją w PostgreSQL.
const fields = {
  guests: [0, 1, 2_147_483_647],
  quantity: [0, 1, 99_999_999],
  sort: [0, -2_147_483_648, 2_147_483_647],
  target: [2, 1, 100],
  delivery: [2, 0, 9_999_999_999.99],
  price: [2, 0.01, 9_999_999_999.99],
  portion: [3, 0.001, 99_999.999],
  yield: [3, 0.001, 9_999_999.999],
  ingredientPrice: [4, 0, 999_999.9999],
  ingredientQuantity: [4, 0.0001, 999_999.9999],
} as const

export function parseField(raw: string, field: keyof typeof fields): number | null {
  const [scale, min, max] = fields[field]
  const text = raw.trim().replace(',', '.')
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(text) || (text.split('.')[1]?.length ?? 0) > scale) return null
  const value = Number(text)
  return Number.isFinite(value) && value >= min && value <= max ? value : null
}

// Liczba jako tekst do pola formularza: po polsku z przecinkiem (0,35 zamiast 0.35).
export function fieldText(value: number | string): string {
  return String(value).replace('.', ',')
}

// PostgREST może przekazać numeric również jako tekst.
export function readNumber(raw: unknown): number {
  const value = typeof raw === 'string' && /^-?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : raw
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Dane liczbowe są nieprawidłowe. Nie można obliczyć pełnej wyceny.')
  }
  return value
}
