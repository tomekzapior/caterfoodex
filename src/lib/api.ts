import { warsawDate } from './analytics'
import { readNumber } from './numbers'
import { PROFANITY_MESSAGE } from './profanity'
import { supabase } from './supabase'
import { isValidNip, normalizeNip } from './calc'
import type {
  Category,
  Client,
  ClientInput,
  DishWithRecipe,
  Ingredient,
  NipLookupResult,
  OrderItem,
  OrderPayload,
  OrderStatus,
  OrderWithItems,
  UnitType,
} from './types'

export type { ClientInput, NipLookupResult, OrderItemInput, OrderPayload } from './types'

function toNumOrNull(value: unknown): number | null {
  return value === null ? null : readNumber(value)
}

export class OrderConflictError extends Error {}

type DataError = { message?: string; code?: string; status?: number }

export function databaseMessage(error: DataError | null, fallback: string): string {
  const { code, status, message = '' } = error ?? {}
  if (code === 'CF002') return PROFANITY_MESSAGE
  if (status === 401 || code === 'PGRST301' || code === 'PGRST303' ||
      /JWT expired|expired JWT|Brak autoryzacji|session expired/i.test(message)) {
    return 'Sesja wygasła. Zaloguj się ponownie.'
  }
  if (status === 429 || code === 'CFX_RATE_LIMIT' || /too many requests/i.test(message)) {
    return 'Za dużo operacji. Spróbuj ponownie za kilka minut.'
  }
  if (code === '23505' || /duplicate key|unique constraint/i.test(message)) {
    if (/clients_nip/.test(message)) return 'Klient z tym NIP-em już istnieje.'
    if (/ingredients_name/.test(message)) return 'Surowiec o tej nazwie już istnieje.'
    if (/categories_name/.test(message)) return 'Kategoria o tej nazwie już istnieje.'
    if (/dish_ingredients/.test(message)) return 'Ten sam surowiec występuje w recepturze więcej niż raz.'
    return 'Taki wpis już istnieje. Sprawdź nazwę i pozostałe dane.'
  }
  if (/^Limit demo dla tabeli/.test(message)) return 'Osiągnięto limit wpisów w wersji demo.'
  if (code === '22003' || /numeric field overflow|out of range/i.test(message)) {
    return 'Wartość przekracza dozwolony zakres. Sprawdź ilości i ceny.'
  }
  // Funkcje bazy zwracają błędy zarówno w treści wyniku, jak i poza nią.
  if (/^(Limit demo|Zamówienie|Wycena|Nie można|Podaj|Kategoria|Danie|Klient|Surowiec|Cena|Porcja|Koszt|Pozycja|Docelowy|Domyślna|Każdy|Receptura|Uzysk|NIP|Liczba|Notatki|Nieprawidłow|Edycja|Data |Przeliczyć|Usunąć|Przejście|Ta sama|Nieznany)/u.test(message)) {
    return message
  }
  return fallback
}

function fail(message: string, error: DataError | null): never {
  throw new Error(databaseMessage(error, message))
}

function nullableText(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function normalizeClientInput(input: Partial<ClientInput>): Partial<ClientInput> {
  const normalized: Partial<ClientInput> = {}

  if (input.name !== undefined) normalized.name = input.name.trim()
  if (input.nip !== undefined) {
    const nip = normalizeNip(input.nip ?? '')
    if (nip !== '' && !isValidNip(nip)) throw new Error('NIP jest nieprawidłowy')
    normalized.nip = nip === '' ? null : nip
  }
  if (input.email !== undefined) normalized.email = nullableText(input.email)
  if (input.phone !== undefined) normalized.phone = nullableText(input.phone)
  if (input.address !== undefined) normalized.address = nullableText(input.address)
  if (input.notes !== undefined) normalized.notes = nullableText(input.notes)
  if (input.is_active !== undefined) normalized.is_active = input.is_active

  return normalized
}

function unwrapRpc(
  message: string,
  data: unknown,
  error: { message?: string } | null,
): Record<string, unknown> {
  if (error) fail(message, error)
  if (data == null || typeof data !== 'object' || Array.isArray(data)) fail(message, null)

  const result = data as Record<string, unknown>
  if (typeof result.error === 'string' && result.error !== '') {
    if (result.code === 'CF001') throw new OrderConflictError(result.error)
    fail(message, {
      message: result.error,
      code: typeof result.code === 'string' ? result.code : undefined,
    })
  }
  if (result.success !== true) fail(message, null)

  return result
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapCategory(row: any): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color ?? null,
    sort_order: readNumber(row.sort_order),
    default_portion_qty: toNumOrNull(row.default_portion_qty),
  }
}

function mapIngredient(row: any): Ingredient {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit as UnitType,
    price: readNumber(row.price),
    is_active: Boolean(row.is_active),
    updated_at: row.updated_at,
  }
}

function mapDishWithRecipe(row: any): DishWithRecipe {
  return {
    id: row.id,
    name: row.name,
    category_id: row.category_id,
    unit: row.unit as UnitType,
    yield_qty: readNumber(row.yield_qty),
    food_cost: readNumber(row.food_cost),
    is_active: Boolean(row.is_active),
    recipe: (row.recipe ?? []).map((item: any) => ({
      id: item.id,
      dish_id: item.dish_id,
      ingredient_id: item.ingredient_id,
      quantity: readNumber(item.quantity),
      ingredient: mapIngredient(item.ingredient),
    })),
  }
}

function mapClient(row: any): Client {
  return {
    id: row.id,
    name: row.name,
    nip: row.nip ?? null,
    email: row.email ?? null,
    phone: row.phone ?? null,
    address: row.address ?? null,
    notes: row.notes ?? null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  }
}

function mapOrderItem(row: any): OrderItem {
  return {
    id: row.id,
    order_id: row.order_id,
    dish_id: row.dish_id,
    dish_name: row.dish_name,
    quantity: readNumber(row.quantity),
    portion_qty: readNumber(row.portion_qty),
    food_cost_unit: readNumber(row.food_cost_unit),
    selling_price_unit: readNumber(row.selling_price_unit),
    manual_price_unit: toNumOrNull(row.manual_price_unit),
    notes: row.notes ?? null,
  }
}

function mapOrderWithItems(row: any): OrderWithItems {
  return {
    id: row.id,
    order_number: row.order_number,
    client_id: row.client_id,
    client_name: row.client_name,
    event_date: row.event_date,
    event_time: row.event_time ?? null,
    guest_count: toNumOrNull(row.guest_count),
    target_fc_pct: readNumber(row.target_fc_pct),
    delivery_price: readNumber(row.delivery_price),
    status: row.status as OrderStatus,
    notes: row.notes ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    quoted_at: row.quoted_at ?? null,
    confirmed_at: row.confirmed_at ?? null,
    done_at: row.done_at ?? null,
    cancelled_at: row.cancelled_at ?? null,
    items: (row.items ?? []).map(mapOrderItem),
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order')
    .order('name')
  if (error) fail('Nie udało się pobrać kategorii', error)
  return (data ?? []).map(mapCategory)
}

export async function fetchIngredients(): Promise<Ingredient[]> {
  const { data, error } = await supabase.from('ingredients').select('*').order('name')
  if (error) fail('Nie udało się pobrać surowców', error)
  return (data ?? []).map(mapIngredient)
}

export async function fetchDishesWithRecipes(): Promise<DishWithRecipe[]> {
  const { data, error } = await supabase
    .from('dishes')
    .select('*, recipe:dish_ingredients(*, ingredient:ingredients(*))')
    .order('name')
  if (error) fail('Nie udało się pobrać dań', error)
  return (data ?? []).map(mapDishWithRecipe)
}

export async function fetchClients(): Promise<Client[]> {
  const { data, error } = await supabase.from('clients').select('*').order('name')
  if (error) fail('Nie udało się pobrać klientów', error)
  return (data ?? []).map(mapClient)
}

export async function createClient(input: ClientInput): Promise<Client> {
  const payload = normalizeClientInput(input)
  if (!payload.name) throw new Error('Podaj nazwę klienta')

  const { data, error } = await supabase.rpc('save_client', { payload, p_id: null })
  if (error || !data?.id) fail('Nie udało się dodać klienta', error)
  return mapClient(data)
}

export async function updateClient(
  id: string,
  input: Partial<ClientInput>,
): Promise<Client> {
  const payload = normalizeClientInput(input)
  if (payload.name !== undefined && payload.name === '') throw new Error('Podaj nazwę klienta')

  const { data, error } = await supabase.rpc('save_client', { payload, p_id: id })
  if (error || !data?.id) fail('Nie udało się zapisać klienta', error)
  return mapClient(data)
}

interface WhiteListResponse {
  result?: {
    subject?: {
      nip?: string | null
      name?: string | null
      workingAddress?: string | null
      residenceAddress?: string | null
      statusVat?: string | null
    } | null
    requestId?: string | null
  } | null
  message?: string
}

export async function lookupNip(
  value: string,
  date = warsawDate().today,
  signal?: AbortSignal,
): Promise<NipLookupResult> {
  const nip = normalizeNip(value)
  if (!isValidNip(nip)) throw new Error('NIP jest nieprawidłowy')

  const url =
    'https://wl-api.mf.gov.pl/api/search/nip/' +
    encodeURIComponent(nip) +
    '?date=' +
    encodeURIComponent(date)

  let response: Response
  try {
    response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  } catch {
    throw new Error('Nie udało się połączyć z Białą Listą MF')
  }

  let body: WhiteListResponse
  try {
    body = (await response.json()) as WhiteListResponse
  } catch {
    throw new Error('Biała Lista MF zwróciła nieprawidłową odpowiedź')
  }

  if (!response.ok) {
    throw new Error(body.message || 'Biała Lista MF odrzuciła zapytanie')
  }

  const subject = body.result?.subject
  if (!subject?.name) throw new Error('Nie znaleziono firmy o podanym NIP-ie')

  if (subject.nip && normalizeNip(subject.nip) !== nip) {
    throw new Error('Dane z rejestru dotyczą innego NIP-u')
  }
  return {
    nip,
    name: subject.name,
    address: subject.workingAddress?.trim() || subject.residenceAddress?.trim() || '',
    statusVat: subject.statusVat ?? null,
    requestId: body.result?.requestId ?? null,
  }
}

export async function fetchOrdersWithItems(): Promise<OrderWithItems[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*, items:order_items(*)')
    .order('event_date', { ascending: false })
    .order('order_number', { ascending: false })
  if (error) fail('Nie udało się pobrać zamówień', error)
  return (data ?? []).map(mapOrderWithItems)
}

export async function createOrder(
  payload: OrderPayload,
): Promise<{ order_id: string; order_number: string }> {
  const { data, error } = await supabase.rpc('create_order', { payload })
  const result = unwrapRpc('Nie udało się utworzyć zamówienia', data, error)
  if (typeof result.order_id !== 'string' || typeof result.order_number !== 'string') {
    fail('Nie udało się utworzyć zamówienia', null)
  }
  return { order_id: result.order_id, order_number: result.order_number }
}

type OrderVersion = Pick<OrderWithItems, 'id' | 'updated_at'>

function orderParams(order: OrderVersion) {
  return { p_order_id: order.id, p_expected_updated_at: order.updated_at }
}

export async function updateOrder(order: OrderVersion, payload: OrderPayload): Promise<void> {
  const { data, error } = await supabase.rpc('update_order', {
    ...orderParams(order),
    payload,
  })
  unwrapRpc('Nie udało się zapisać zamówienia', data, error)
}

export async function updateOrderInternalNotes(
  order: OrderVersion,
  internalNotes: string | null,
): Promise<void> {
  const { data, error } = await supabase.rpc('update_order_notes', {
    ...orderParams(order),
    p_internal_notes: internalNotes,
  })
  unwrapRpc('Nie udało się zapisać notatek', data, error)
}

export async function setOrderStatus(
  order: OrderVersion,
  newStatus: Exclude<OrderStatus, 'draft'>,
): Promise<OrderStatus> {
  const { data, error } = await supabase.rpc('set_order_status', {
    ...orderParams(order),
    p_new_status: newStatus,
  })
  const result = unwrapRpc('Nie udało się zmienić statusu zamówienia', data, error)
  return (typeof result.status === 'string' ? result.status : newStatus) as OrderStatus
}

export async function deleteOrder(order: OrderVersion): Promise<void> {
  const { data, error } = await supabase.rpc('delete_order', orderParams(order))
  unwrapRpc('Nie udało się usunąć zamówienia', data, error)
}

export async function recalcOrderPrices(order: OrderVersion): Promise<number> {
  const { data, error } = await supabase.rpc('recalc_order_prices', orderParams(order))
  const result = unwrapRpc('Nie udało się przeliczyć zamówienia', data, error)
  return readNumber(result.updated_items)
}

export interface CategoryInput {
  name: string
  color: string | null
  sort_order: number
  default_portion_qty: number | null
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const { data, error } = await supabase.rpc('save_category', { payload: input, p_id: null })
  if (error || !data?.id) fail('Nie udało się dodać kategorii', error)
  return mapCategory(data)
}

export async function updateCategory(
  id: string,
  input: Partial<CategoryInput>,
): Promise<Category> {
  const { data, error } = await supabase.rpc('save_category', { payload: input, p_id: id })
  if (error || !data?.id) fail('Nie udało się zapisać kategorii', error)
  return mapCategory(data)
}

export async function createIngredient(input: {
  name: string
  unit: UnitType
  price: number
}): Promise<Ingredient> {
  const { data, error } = await supabase.rpc('save_ingredient', { payload: input, p_id: null })
  if (error || !data?.id) fail('Nie udało się dodać surowca', error)
  return mapIngredient(data)
}

export async function updateIngredient(
  id: string,
  input: Partial<{ name: string; unit: UnitType; price: number; is_active: boolean }>,
): Promise<Ingredient> {
  const { data, error } = await supabase.rpc('save_ingredient', { payload: input, p_id: id })
  if (error || !data?.id) fail('Nie udało się zapisać surowca', error)
  return mapIngredient(data)
}

// Atomowy zapis dania z recepturą: jedna transakcyjna funkcja RPC zamiast
// dwóch requestów (dish + dish_ingredients), które mogły rozjechać się w połowie.
export async function saveDish(input: {
  id?: string
  name: string
  category_id: string
  unit: UnitType
  yield_qty: number
  is_active?: boolean
  recipe: { ingredient_id: string; quantity: number }[]
}): Promise<string> {
  const { data, error } = await supabase.rpc('save_dish', { payload: input })
  const result = unwrapRpc('Nie udało się zapisać dania', data, error)
  return result.dish_id as string
}
