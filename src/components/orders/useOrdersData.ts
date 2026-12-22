import { useCallback, useEffect, useRef, useState } from 'react'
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

  const latest = useRef(0)
  const load = useCallback(async () => {
    const request = ++latest.current
    setLoading(true)
    setError('')
    try {
      const [nextOrders, nextClients, nextCategories, nextDishes] = await Promise.all([
        fetchOrdersWithItems(),
        fetchClients(),
        fetchCategories(),
        fetchDishesWithRecipes(),
      ])
      if (request !== latest.current) return
      setOrders(nextOrders)
      setClients(nextClients)
      setCategories(nextCategories)
      setDishes(nextDishes)
    } catch (err) {
      if (request !== latest.current) return
      setError(err instanceof Error ? err.message : 'Nie udało się wczytać zamówień')
    } finally {
      if (request === latest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { orders, clients, categories, dishes, loading, error, refetch: load }
}
