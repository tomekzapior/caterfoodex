import { useCallback, useEffect, useState } from 'react'
import { fetchOrdersWithItems } from '../../lib/api'
import type { OrderWithItems } from '../../lib/types'

export function useDashboardData() {
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      setOrders(await fetchOrdersWithItems())
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Nie udało się wczytać danych dashboardu',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { orders, loading, error, refetch: load }
}
