import { useCallback, useEffect, useState } from 'react'
import {
  fetchCategories,
  fetchClients,
  fetchDishesWithRecipes,
  fetchOrdersWithItems,
} from '../../lib/api'
import type { Category, Client, DishWithRecipe, OrderWithItems } from '../../lib/types'

export function useOrdersData() {
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [dishes, setDishes] = useState<DishWithRecipe[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [nextOrders, nextClients, nextCategories, nextDishes] = await Promise.all([
        fetchOrdersWithItems(),
        fetchClients(),
        fetchCategories(),
        fetchDishesWithRecipes(),
      ])
      setOrders(nextOrders)
      setClients(nextClients)
      setCategories(nextCategories)
      setDishes(nextDishes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wczytać zamówień')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { orders, clients, categories, dishes, loading, error, refetch: load }
}
