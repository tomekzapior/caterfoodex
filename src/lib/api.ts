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

// PostgREST serializuje kolumny numeric jako stringi; mappery sprowadzają je do number.
function toNum(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number.parseFloat(value)
  return 0
}

function toNumOrNull(value: unknown): number | null {
  if (value == null) return null
  return toNum(value)
}

function fail(message: string, error: { message?: string } | null): never {
  throw new Error(error?.message ? `${message} (${error.message})` : message)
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
    fail(message, { message: result.error })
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
    sort_order: Number(row.sort_order ?? 0),
    default_portion_qty: toNumOrNull(row.default_portion_qty),
  }
}

function mapIngredient(row: any): Ingredient {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit as UnitType,
    price: toNum(row.price),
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
    yield_qty: toNum(row.yield_qty),
    food_cost: toNum(row.food_cost),
    is_active: Boolean(row.is_active),
    recipe: (row.recipe ?? []).map((item: any) => ({
      id: item.id,
      dish_id: item.dish_id,
      ingredient_id: item.ingredient_id,
      quantity: toNum(item.quantity),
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
    quantity: toNum(row.quantity),
    portion_qty: toNum(row.portion_qty),
    food_cost_unit: toNum(row.food_cost_unit),
    selling_price_unit: toNum(row.selling_price_unit),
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
    target_fc_pct: toNum(row.target_fc_pct),
    delivery_price: toNum(row.delivery_price),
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

  const { data, error } = await supabase.from('clients').insert(payload).select().single()
  if (error) fail('Nie udało się dodać klienta', error)
  return mapClient(data)
}

export async function updateClient(
  id: string,
  input: Partial<ClientInput>,
): Promise<Client> {
  const payload = normalizeClientInput(input)
  if (payload.name !== undefined && payload.name === '') throw new Error('Podaj nazwę klienta')

  const { data, error } = await supabase
    .from('clients')
    .update(payload)
    .eq('id', id)
    .select()
    .single()
  if (error) fail('Nie udało się zapisać klienta', error)
  return mapClient(data)
}

function localIsoDate(date: Date): string {
  const year = String(date.getFullYear())
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return [year, month, day].join('-')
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
  date = localIsoDate(new Date()),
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
    response = await fetch(url, { headers: { Accept: 'application/json' } })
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

  return {
    nip: normalizeNip(subject.nip ?? nip),
    name: subject.name,
    address: subject.workingAddress || subject.residenceAddress || '',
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

export async function updateOrder(orderId: string, payload: OrderPayload): Promise<void> {
  const { data, error } = await supabase.rpc('update_order', {
    p_order_id: orderId,
    payload,
  })
  unwrapRpc('Nie udało się zapisać zamówienia', data, error)
}

export async function updateOrderInternalNotes(
  orderId: string,
  internalNotes: string | null,
): Promise<void> {
  const { data, error } = await supabase.rpc('update_order_notes', {
    p_order_id: orderId,
    p_internal_notes: internalNotes,
  })
  unwrapRpc('Nie udało się zapisać notatek', data, error)
}

export async function setOrderStatus(
  orderId: string,
  newStatus: Exclude<OrderStatus, 'draft'>,
): Promise<OrderStatus> {
  const { data, error } = await supabase.rpc('set_order_status', {
    p_order_id: orderId,
    p_new_status: newStatus,
  })
  const result = unwrapRpc('Nie udało się zmienić statusu zamówienia', data, error)
  return (typeof result.status === 'string' ? result.status : newStatus) as OrderStatus
}

export async function deleteOrder(orderId: string): Promise<void> {
  const { data, error } = await supabase.rpc('delete_order', { p_order_id: orderId })
  unwrapRpc('Nie udało się usunąć zamówienia', data, error)
}

export async function recalcOrderPrices(orderId: string): Promise<number> {
  const { data, error } = await supabase.rpc('recalc_order_prices', { p_order_id: orderId })
  const result = unwrapRpc('Nie udało się przeliczyć zamówienia', data, error)
  return toNum(result.updated_items)
}

export interface CategoryInput {
  name: string
  color: string | null
  sort_order: number
  default_portion_qty: number | null
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const { data, error } = await supabase.from('categories').insert(input).select().single()
  if (error) fail('Nie udało się dodać kategorii', error)
  return mapCategory(data)
}

export async function updateCategory(
  id: string,
  input: Partial<CategoryInput>,
): Promise<Category> {
  const { data, error } = await supabase
    .from('categories')
    .update(input)
    .eq('id', id)
    .select()
    .single()
  if (error) fail('Nie udało się zapisać kategorii', error)
  return mapCategory(data)
}

export async function createIngredient(input: {
  name: string
  unit: UnitType
  price: number
}): Promise<Ingredient> {
  const { data, error } = await supabase.from('ingredients').insert(input).select().single()
  if (error) fail('Nie udało się dodać surowca', error)
  return mapIngredient(data)
}

export async function updateIngredient(
  id: string,
  input: Partial<{ name: string; unit: UnitType; price: number; is_active: boolean }>,
): Promise<Ingredient> {
  const { data, error } = await supabase
    .from('ingredients')
    .update(input)
    .eq('id', id)
    .select()
    .single()
  if (error) fail('Nie udało się zapisać surowca', error)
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
