import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchCategories, fetchDishesWithRecipes, fetchIngredients } from '../../lib/api'
import type { Category, DishWithRecipe, Ingredient } from '../../lib/types'

export function useKitchenData() {
  const [categories, setCategories] = useState<Category[]>([])
  const [ingredients, setIngredients] = useState<Ingredient[]>([])
  const [dishes, setDishes] = useState<DishWithRecipe[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const latest = useRef(0)
  const load = useCallback(async () => {
    const request = ++latest.current
    setLoading(true)
    setError('')
    try {
      const [cats, ings, dshs] = await Promise.all([
        fetchCategories(),
        fetchIngredients(),
        fetchDishesWithRecipes(),
      ])
      if (request !== latest.current) return
      setCategories(cats)
      setIngredients(ings)
      setDishes(dshs)
    } catch (err) {
      if (request !== latest.current) return
      setError(err instanceof Error ? err.message : 'Nie udało się wczytać danych kuchni')
    } finally {
      if (request === latest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { categories, ingredients, dishes, loading, error, refetch: load }
}
