import { useCallback, useEffect, useState } from 'react'
import { fetchClients, fetchOrdersWithItems } from '../../lib/api'
import type { Client, OrderWithItems } from '../../lib/types'

export function useClientsData() {
  const [clients, setClients] = useState<Client[]>([])
  const [orders, setOrders] = useState<OrderWithItems[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const [nextClients, nextOrders] = await Promise.all([
        fetchClients(),
        fetchOrdersWithItems(),
      ])
      setClients(nextClients)
      setOrders(nextOrders)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wczytać klientów')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { clients, orders, loading, error, refetch: load }
}
