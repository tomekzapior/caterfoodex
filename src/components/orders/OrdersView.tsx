import { CalendarDays, LoaderCircle, Plus, Search, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatPLN, orderTotals } from '../../lib/calc'
import type { OrderStatus, OrderWithItems } from '../../lib/types'
import { Button } from '../Button'
import { EmptyState } from '../EmptyState'
import { inputClass } from '../Field'
import { PageHeader } from '../PageHeader'
import {
  SortableTh,
  clickableRowFocus,
  clickableRowProps,
  compareValues,
  useSort,
} from '../SortableTh'
import { OrderModal } from './OrderModal'
import { OrderStatusBadge, orderStatusLabel } from './OrderStatusBadge'
import { useOrdersData } from './useOrdersData'

type StatusFilter = 'all' | OrderStatus
type OrderSortKey = 'number' | 'date' | 'client' | 'guests' | 'value' | 'status'

const statuses: OrderStatus[] = ['draft', 'quoted', 'confirmed', 'done', 'cancelled']

const tdClass = 'px-4 py-3 text-sm'

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function orderValue(order: OrderWithItems): number {
  return orderTotals(order.items, order.delivery_price).total
}

export function OrdersView() {
  const { orders, clients, categories, dishes, loading, error, refetch } = useOrdersData()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [modal, setModal] = useState<{ open: boolean; order: OrderWithItems | null }>({
    open: false,
    order: null,
  })
  const newRequestHandledRef = useRef(false)

  useEffect(() => {
    if (searchParams.get('new') !== '1') {
      newRequestHandledRef.current = false
      return
    }
    if (loading || error || newRequestHandledRef.current) return

    newRequestHandledRef.current = true
    setModal({ open: true, order: null })

    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('new')
    setSearchParams(nextParams, { replace: true })
  }, [error, loading, searchParams, setSearchParams])

  const statusCounts = useMemo(
    () =>
      statuses.reduce<Record<OrderStatus, number>>(
        (result, item) => ({ ...result, [item]: orders.filter((order) => order.status === item).length }),
        { draft: 0, quoted: 0, confirmed: 0, done: 0, cancelled: 0 },
      ),
    [orders],
  )

  const query = search.trim().toLocaleLowerCase('pl-PL')
  const { sort, toggle } = useSort<OrderSortKey>('date', 'desc')
  const filteredOrders = useMemo(() => {
    const matching = orders.filter(
      (order) =>
        (status === 'all' || order.status === status) &&
        (query === '' ||
          order.order_number.toLocaleLowerCase('pl-PL').includes(query) ||
          order.client_name.toLocaleLowerCase('pl-PL').includes(query)),
    )
    const sortValue = new Map<string, unknown>(
      matching.map((order) => [
        order.id,
        sort.key === 'number'
          ? order.order_number
          : sort.key === 'date'
            ? `${order.event_date}T${order.event_time ?? '00:00'}`
            : sort.key === 'client'
              ? order.client_name
              : sort.key === 'guests'
                ? order.guest_count
                : sort.key === 'value'
                  ? orderValue(order)
                  : statuses.indexOf(order.status),
      ]),
    )
    return [...matching].sort((left, right) =>
      compareValues(sortValue.get(left.id), sortValue.get(right.id), sort.dir),
    )
  }, [orders, query, sort, status])

  const openOrder = (order: OrderWithItems) => setModal({ open: true, order })

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={
          <Button
            className="max-md:h-10"
            onClick={() => setModal({ open: true, order: null })}
            variant="primary"
          >
            <Plus aria-hidden="true" className="size-4" />
            Nowe zamówienie
          </Button>
        }
        description="Od szkicu oferty po zrealizowany event. Ceny liczą się z receptur i docelowego food cost."
        title="Zamówienia"
      />

      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted" role="status">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
          Wczytywanie zamówień
        </div>
      ) : error ? (
        <div className="mt-8 flex flex-col items-start gap-3 rounded-sm bg-brick-tint px-4 py-3">
          <p className="text-sm text-brick-text">{error}</p>
          <Button onClick={() => void refetch()}>Spróbuj ponownie</Button>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={() => setModal({ open: true, order: null })} variant="primary">
              Dodaj pierwsze zamówienie
            </Button>
          }
          description="Wybierz klienta i dania z gotowymi recepturami, a koszty, ceny i marża policzą się same."
          title="Brak zamówień"
        />
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-72">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                />
                <input
                  aria-label="Szukaj zamówienia"
                  className={`${inputClass} max-md:h-10 pl-9`}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Numer lub klient"
                  value={search}
                />
              </div>
              <select
                aria-label="Filtruj po statusie"
                className={`${inputClass} max-md:h-10 sm:w-52`}
                onChange={(event) => setStatus(event.target.value as StatusFilter)}
                value={status}
              >
                <option value="all">Wszystkie statusy ({orders.length})</option>
                {statuses.map((item) => (
                  <option key={item} value={item}>
                    {orderStatusLabel(item)} ({statusCounts[item]})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs tabular-nums text-ink-muted" aria-live="polite">
              {filteredOrders.length} z {orders.length}
            </p>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="mt-6 rounded-md border border-line bg-surface px-5 py-8 text-center">
              <p className="font-display text-lg text-ink">Brak pasujących zamówień</p>
              <p className="mt-2 text-sm text-ink-muted">Zmień wyszukiwanie albo filtr statusu.</p>
              <Button
                className="mt-4"
                onClick={() => {
                  setSearch('')
                  setStatus('all')
                }}
                variant="secondary"
              >
                Wyczyść filtry
              </Button>
            </div>
          ) : (
            <>
              <div className="mt-5 hidden overflow-hidden rounded-md border border-line bg-surface xl:block">
                <table className="w-full border-collapse">
                  <caption className="sr-only">
                    Lista zamówień spełniających wybrane kryteria
                  </caption>
                  <thead>
                    <tr className="border-b border-line">
                      <SortableTh label="Numer" onSort={toggle} sort={sort} sortKey="number" />
                      <SortableTh
                        defaultDir="desc"
                        label="Termin"
                        onSort={toggle}
                        sort={sort}
                        sortKey="date"
                      />
                      <SortableTh label="Klient" onSort={toggle} sort={sort} sortKey="client" />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Goście"
                        onSort={toggle}
                        sort={sort}
                        sortKey="guests"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Wartość netto"
                        onSort={toggle}
                        sort={sort}
                        sortKey="value"
                      />
                      <SortableTh label="Status" onSort={toggle} sort={sort} sortKey="status" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr
                        className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus}`}
                        key={order.id}
                        {...clickableRowProps(() => openOrder(order))}
                      >
                        <td className={`${tdClass} font-medium tabular-nums text-ink`}>
                          {order.order_number}
                        </td>
                        <td className={`${tdClass} text-ink-muted`}>
                          {dateLabel(order.event_date)}
                          {order.event_time ? (
                            <span className="ml-1 tabular-nums">· {order.event_time.slice(0, 5)}</span>
                          ) : null}
                        </td>
                        <td className={`${tdClass} max-w-64 truncate text-ink`}>{order.client_name}</td>
                        <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                          {order.guest_count ?? '-'}
                        </td>
                        <td className={`${tdClass} text-right font-medium tabular-nums text-ink`}>
                          {formatPLN(orderValue(order))}
                        </td>
                        <td className={tdClass}>
                          <OrderStatusBadge status={order.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="mt-5 flex flex-col gap-3 xl:hidden">
                {filteredOrders.map((order) => (
                  <li className="rounded-md border border-line bg-surface p-4" key={order.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium tabular-nums text-ink">{order.order_number}</p>
                        <p className="mt-1 text-sm text-ink">{order.client_name}</p>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
                      <div>
                        <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <CalendarDays aria-hidden="true" className="size-3.5" />
                          Termin
                        </dt>
                        <dd className="mt-1 tabular-nums text-ink">
                          {dateLabel(order.event_date)}
                          {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                          <Users aria-hidden="true" className="size-3.5" />
                          Goście
                        </dt>
                        <dd className="mt-1 tabular-nums text-ink">{order.guest_count ?? '-'}</dd>
                      </div>
                      <div className="col-span-2 flex items-baseline justify-between border-t border-line pt-3">
                        <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">
                          Wartość netto
                        </dt>
                        <dd className="text-lg font-semibold tracking-tight tabular-nums text-ink">
                          {formatPLN(orderValue(order))}
                        </dd>
                      </div>
                    </dl>
                    <Button
                      className="mt-4 w-full max-md:h-10"
                      onClick={() => openOrder(order)}
                      variant="secondary"
                    >
                      Otwórz zamówienie
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <OrderModal
        categories={categories}
        clients={clients}
        dishes={dishes}
        onClose={() => setModal((current) => ({ ...current, open: false }))}
        onSaved={refetch}
        open={modal.open}
        order={modal.order}
      />
    </section>
  )
}
