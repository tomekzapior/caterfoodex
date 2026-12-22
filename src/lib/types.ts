export type UnitType = 'piece' | 'kilo' | 'liter'
export type OrderStatus = 'draft' | 'quoted' | 'confirmed' | 'done' | 'cancelled'
export type RecipeStatus = 'complete' | 'incomplete' | 'missing'

export interface Category {
  id: string
  name: string
  color: string | null
  sort_order: number
  default_portion_qty: number | null
}

export interface Ingredient {
  id: string
  name: string
  unit: UnitType
  price: number
  is_active: boolean
  updated_at: string
}

export interface Dish {
  id: string
  name: string
  category_id: string
  unit: UnitType
  yield_qty: number
  food_cost: number
  is_active: boolean
}

export interface DishIngredient {
  id: string
  dish_id: string
  ingredient_id: string
  quantity: number
}

export interface DishWithRecipe extends Dish {
  recipe: (DishIngredient & { ingredient: Ingredient })[]
}

export interface Client {
  id: string
  name: string
  nip: string | null
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
  is_active: boolean
  created_at: string
}

export interface ClientInput {
  name: string
  nip: string | null
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
  is_active: boolean
}

export interface NipLookupResult {
  nip: string
  name: string
  address: string
  statusVat: string | null
  requestId: string | null
}

export interface Order {
  id: string
  order_number: string
  client_id: string
  client_name: string
  event_date: string
  event_time: string | null
  guest_count: number | null
  target_fc_pct: number
  delivery_price: number
  status: OrderStatus
  notes: string | null
  created_at: string
  updated_at: string
  quoted_at: string | null
  confirmed_at: string | null
  done_at: string | null
  cancelled_at: string | null
}

export interface OrderItem {
  id: string
  order_id: string
  dish_id: string
  dish_name: string
  quantity: number
  portion_qty: number
  food_cost_unit: number
  selling_price_unit: number
  manual_price_unit: number | null
  notes: string | null
}

export interface OrderWithItems extends Order {
  items: OrderItem[]
}

export interface OrderItemInput {
  expected_cost: number
  expected_price: number
  expected_unit: UnitType
  id?: string
  dish_id: string
  quantity: number
  portion_qty: number | null
  manual_price_unit: number | null
  notes: string | null
}

export interface OrderPayload {
  client_id: string
  event_date: string
  event_time: string | null
  guest_count: number | null
  target_fc_pct: number
  delivery_price: number
  notes: string | null
  items?: OrderItemInput[]
}
