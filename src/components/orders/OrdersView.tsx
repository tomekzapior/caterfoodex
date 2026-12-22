import { LoaderCircle, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatCount, formatPLN, orderTotals, plural } from '../../lib/calc'
import type { OrderStatus, OrderWithItems } from '../../lib/types'
import { Button } from '../Button'
import { EmptyState } from '../EmptyState'
import { inputClass } from '../Field'
import { HeaderIconButton, PageHeader, headerIconClass } from '../PageHeader'
import {
  SortableTh,
  clickableRowFocus,
  clickableRowProps,
  RowOpenButton,
  compareValues,
  useSort,
} from '../SortableTh'
import { OrderModal } from './OrderModal'
import { OrderStatusBadge, orderStatusLabel } from './OrderStatusBadge'
import { useOrdersData } from './useOrdersData'

type StatusFilter = 'all' | OrderStatus
type OrderSortKey = 'number' | 'created' | 'date' | 'client' | 'guests' | 'value' | 'status'

const statuses: OrderStatus[] = ['draft', 'quoted', 'confirmed', 'done', 'cancelled']

const tdClass = 'px-4 py-3 text-sm'

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function createdLabel(value: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Warsaw',
  }).format(new Date(value))
}

function orderValue(order: OrderWithItems): number {
  return orderTotals(order.items, order.delivery_price).total
}

export function OrdersView() {
  const { orders, clients, categories, dishes, loading, error, refetch } = useOrdersData()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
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

  // Wejście z raportu albo z pulpitu: /zamowienia?zamowienie=<id> otwiera od razu to zamówienie.
  const requestedOrderId = searchParams.get('zamowienie')
  useEffect(() => {
    if (!requestedOrderId || loading || error) return

    const requested = orders.find((order) => order.id === requestedOrderId)
    if (requested) setModal({ open: true, order: requested })

    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('zamowienie')
    setSearchParams(nextParams, { replace: true })
  }, [error, loading, orders, requestedOrderId, searchParams, setSearchParams])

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
          : sort.key === 'created'
            ? order.created_at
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
    <section aria-labelledby="page-title" className="page-fit">
      <PageHeader
        actions={
          <Button
            className="max-lg:h-10"
            onClick={() => setModal({ open: true, order: null })}
            variant="primary"
          >
            <Plus aria-hidden="true" className="size-4" />
            Nowe zamówienie
          </Button>
        }
        description="Od szkicu oferty po zrealizowany event. Ceny liczą się z receptur i docelowego food cost."
        mobile={
          <>
            <HeaderIconButton
              label="Szukaj zamówienia"
              onClick={() => setSearchOpen((current) => !current)}
              pressed={searchOpen}
              tone={searchOpen || search ? 'active' : 'plain'}
            >
              <Search aria-hidden="true" className="size-5" />
            </HeaderIconButton>
            <label className={headerIconClass(status === 'all' ? 'plain' : 'active')} title="Filtruj po statusie">
              <SlidersHorizontal aria-hidden="true" className="size-5" />
              <select
                aria-label="Filtruj po statusie"
                className="absolute inset-0 cursor-pointer opacity-0"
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
            </label>
            <HeaderIconButton
              label="Nowe zamówienie"
              onClick={() => setModal({ open: true, order: null })}
              tone="primary"
            >
              <Plus aria-hidden="true" className="size-5" />
            </HeaderIconButton>
          </>
        }
        title="Zamówienia"
      />

      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted" role="status">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-pine" />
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
{searchOpen || search ? (
            <div className="relative mt-3 lg:hidden">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
              />
              <input
                aria-label="Szukaj zamówienia"
                autoFocus={searchOpen}
                className={`${inputClass} h-10 pl-9`}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Numer lub klient"
                type="search"
                value={search}
              />
            </div>
          ) : null}
          {query !== '' || status !== 'all' ? (
            <p className="mt-2 text-xs tabular-nums text-ink-muted lg:hidden" aria-live="polite">
              {status === 'all' ? '' : `${orderStatusLabel(status)}, `}
              {filteredOrders.length} z {orders.length}
            </p>
          ) : null}
          <div className="mt-5 flex items-center justify-between gap-3 max-lg:hidden">
            <div className="flex gap-3">
              <div className="relative w-72">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                />
                <input
                  aria-label="Szukaj zamówienia"
                  className={`${inputClass} max-lg:h-10 pl-9`}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Numer lub klient"
                  value={search}
                />
              </div>
              <select
                aria-label="Filtruj po statusie"
                className={`${inputClass} max-lg:h-10 sm:w-52`}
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
              <div className="scroll-area mt-4 hidden rounded-md border border-line bg-surface lg:block">
                <table className="w-full border-collapse">
                  <caption className="sr-only">
                    Lista zamówień spełniających wybrane kryteria
                  </caption>
                  <thead>
                    <tr>
                      <SortableTh label="Numer" onSort={toggle} sort={sort} sortKey="number" />
                      <SortableTh
                        defaultDir="desc"
                        label="Utworzono"
                        onSort={toggle}
                        sort={sort}
                        sortKey="created"
                      />
                      <SortableTh
                        defaultDir="desc"
                        label="Termin"
                        onSort={toggle}
                        sort={sort}
                        sortKey="date"
                      />
                      <SortableTh label="Klient" onSort={toggle} sort={sort} sortKey="client" />
                      <SortableTh
                        align="center"
                        className="@max-[60rem]:hidden"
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
                        className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus}`}
                        key={order.id}
                        {...clickableRowProps(() => openOrder(order))}
                      >
                        <td className={`${tdClass} whitespace-nowrap font-medium tabular-nums text-ink`}>
                          <RowOpenButton
                            label={`Otwórz zamówienie ${order.order_number}`}
                            onOpen={() => openOrder(order)}
                          >
                            {order.order_number}
                          </RowOpenButton>
                        </td>
                        <td className={`${tdClass} whitespace-nowrap tabular-nums text-ink-muted`}>
                          {createdLabel(order.created_at)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-ink-muted`}>
                          {dateLabel(order.event_date)}
                          {order.event_time ? (
                            <span className="tabular-nums">, {order.event_time.slice(0, 5)}</span>
                          ) : null}
                        </td>
                        <td className={`${tdClass} w-full max-w-0 truncate text-ink`}>{order.client_name}</td>
                        <td className={`${tdClass} text-center tabular-nums text-ink-muted @max-[60rem]:hidden`}>
                          {order.guest_count != null ? formatCount(order.guest_count) : '-'}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-medium tabular-nums text-ink`}>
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

              {/* Telefon i tablet: zwarte karty, cała karta otwiera zamówienie. */}
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:hidden">
                {filteredOrders.map((order) => (
                  <li className="min-w-0" key={order.id}>
                    <button
                      className="flex w-full flex-col gap-1 rounded-md border border-line bg-surface px-3.5 py-3 text-left transition-colors active:bg-pine-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
                      onClick={() => openOrder(order)}
                      type="button"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="font-medium tabular-nums text-ink">{order.order_number}</span>
                        <OrderStatusBadge status={order.status} />
                      </span>
                      <span className="truncate text-sm text-ink">{order.client_name}</span>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-xs tabular-nums text-ink-muted">
                          {dateLabel(order.event_date)}
                          {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                          {order.guest_count
                            ? `, ${order.guest_count} ${plural(order.guest_count, 'gość', 'goście', 'gości')}`
                            : ''}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {formatPLN(orderValue(order))}
                        </span>
                      </span>
                    </button>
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
