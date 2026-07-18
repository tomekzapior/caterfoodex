import { ArrowRight, LoaderCircle, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatPLN, orderTotals } from '../../lib/calc'
import type { Client, OrderWithItems } from '../../lib/types'
import { Badge } from '../Badge'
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
import { ClientModal } from './ClientModal'
import { useClientsData } from './useClientsData'

interface ClientRowData {
  client: Client
  history: OrderWithItems[]
  orderCount: number
  orderValue: number
}

type ClientSortKey = 'name' | 'nip' | 'orders' | 'value'

const thClass =
  'px-4 py-3 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted'
const tdClass = 'px-4 py-3 text-sm'

function searchableClientText(client: Client): string {
  return [client.name, client.nip, client.email, client.phone, client.address]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('pl-PL')
}

function ClientContact({ client }: { client: Client }) {
  if (!client.email && !client.phone) {
    return <span className="text-ink-faint">-</span>
  }

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {client.email ? (
        <a
          className="break-all text-ink-muted underline decoration-line underline-offset-2 transition-colors hover:text-copper focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper"
          href={`mailto:${client.email}`}
        >
          {client.email}
        </a>
      ) : null}
      {client.phone ? (
        <a
          className="tabular-nums text-ink-muted underline decoration-line underline-offset-2 transition-colors hover:text-copper focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper"
          href={`tel:${client.phone.replace(/\s/g, '')}`}
        >
          {client.phone}
        </a>
      ) : null}
    </div>
  )
}

export function ClientsView() {
  const { clients, orders, loading, error, refetch } = useClientsData()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [clientModal, setClientModal] = useState<{ open: boolean; client: Client | null }>({
    open: false,
    client: null,
  })
  const newRequestHandledRef = useRef(false)

  useEffect(() => {
    if (searchParams.get('new') !== '1') {
      newRequestHandledRef.current = false
      return
    }
    if (loading || error || newRequestHandledRef.current) return

    newRequestHandledRef.current = true
    setClientModal({ open: true, client: null })

    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('new')
    setSearchParams(nextParams, { replace: true })
  }, [error, loading, searchParams, setSearchParams])

  const rows = useMemo<ClientRowData[]>(() => {
    const ordersByClient = new Map<string, OrderWithItems[]>()

    for (const order of orders) {
      const clientOrders = ordersByClient.get(order.client_id) ?? []
      clientOrders.push(order)
      ordersByClient.set(order.client_id, clientOrders)
    }

    return clients.map((client) => {
      const history = ordersByClient.get(client.id) ?? []
      const accountedOrders = history.filter(
        (order) => order.status === 'confirmed' || order.status === 'done',
      )

      return {
        client,
        history,
        orderCount: accountedOrders.length,
        orderValue: accountedOrders.reduce(
          (sum, order) => sum + orderTotals(order.items, order.delivery_price).total,
          0,
        ),
      }
    })
  }, [clients, orders])

  const query = search.trim().toLocaleLowerCase('pl-PL')
  const { sort, toggle } = useSort<ClientSortKey>('name')
  const filteredRows = useMemo(() => {
    const matching = rows.filter(({ client }) => searchableClientText(client).includes(query))
    const sortValue = (row: ClientRowData) =>
      sort.key === 'name'
        ? row.client.name
        : sort.key === 'nip'
          ? row.client.nip
          : sort.key === 'orders'
            ? row.orderCount
            : row.orderValue
    return [...matching].sort((left, right) =>
      compareValues(sortValue(left), sortValue(right), sort.dir),
    )
  }, [query, rows, sort])

  const selectedOrders = clientModal.client
    ? (rows.find(({ client }) => client.id === clientModal.client?.id)?.history ?? []).filter(
        (order) => order.status !== 'cancelled',
      )
    : []

  const openClient = (client: Client | null) => setClientModal({ open: true, client })

  return (
    <section aria-labelledby="page-title">
      <PageHeader
        actions={
          <Button onClick={() => openClient(null)} variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            Nowy klient
          </Button>
        }
        description="Baza firm z kontaktami i historią zamówień."
        title="Klienci"
      />

      {loading ? (
        <div
          aria-live="polite"
          className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
          Wczytywanie klientów
        </div>
      ) : error ? (
        <div className="mt-8 flex flex-col items-start gap-3 rounded-sm bg-brick-tint px-4 py-3">
          <p className="text-sm text-brick-text" role="alert">
            {error}
          </p>
          <Button onClick={() => void refetch()}>Spróbuj ponownie</Button>
        </div>
      ) : clients.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={() => openClient(null)} variant="primary">
              Dodaj pierwszego klienta
            </Button>
          }
          description="Wpisz NIP, a nazwa i adres pobiorą się z Białej Listy. Firmę możesz też dodać ręcznie."
          title="Brak klientów"
        />
      ) : (
        <>
          <div className="relative mt-6 w-full max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
            />
            <input
              aria-label="Szukaj klienta"
              className={`${inputClass} max-md:h-10 pl-9`}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nazwa, NIP albo kontakt"
              type="search"
              value={search}
            />
          </div>

          {filteredRows.length === 0 ? (
            <EmptyState
              action={
                <Button onClick={() => setSearch('')}>Wyczyść wyszukiwanie</Button>
              }
              description={`Nie znaleziono klienta dla „${search.trim()}”. Sprawdź pisownię albo wyszukaj po NIP-ie.`}
              title="Brak wyników"
            />
          ) : (
            <>
              <div className="mt-5 hidden overflow-x-auto rounded-md border border-line bg-surface xl:block">
                <table className="w-full min-w-[880px] border-collapse">
                  <caption className="sr-only">Lista klientów CaterFoodex</caption>
                  <thead>
                    <tr className="border-b border-line">
                      <SortableTh label="Klient" onSort={toggle} sort={sort} sortKey="name" />
                      <SortableTh label="NIP" onSort={toggle} sort={sort} sortKey="nip" />
                      <th className={thClass} scope="col">Kontakt</th>
                      <SortableTh
                        align="right"
                        className="w-32"
                        defaultDir="desc"
                        label="Zamówienia"
                        onSort={toggle}
                        sort={sort}
                        sortKey="orders"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Wartość"
                        onSort={toggle}
                        sort={sort}
                        sortKey="value"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map(({ client, orderCount, orderValue }) => (
                      <tr
                        className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus}`}
                        key={client.id}
                        {...clickableRowProps(() => openClient(client))}
                      >
                        <td className={`${tdClass} max-w-72 font-medium text-ink`}>
                          <div className="flex items-center gap-2">
                            <span>{client.name}</span>
                            {client.is_active ? null : <Badge tone="faint">Nieaktywny</Badge>}
                          </div>
                        </td>
                        <td className={`${tdClass} tabular-nums text-ink-muted`}>
                          {client.nip ?? '-'}
                        </td>
                        <td className={`${tdClass} max-w-64`}>
                          <ClientContact client={client} />
                        </td>
                        <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                          {orderCount}
                        </td>
                        <td className={`${tdClass} text-right font-medium tabular-nums text-ink`}>
                          {formatPLN(orderValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="mt-5 grid gap-3 md:grid-cols-2 xl:hidden">
                {filteredRows.map(({ client, orderCount, orderValue }) => (
                  <li
                    className="flex min-w-0 flex-col rounded-md border border-line bg-surface p-4"
                    key={client.id}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{client.name}</p>
                        <p className="mt-1 text-xs tabular-nums text-ink-muted">
                          NIP {client.nip ?? 'nie podano'}
                        </p>
                      </div>
                      {client.is_active ? null : <Badge tone="faint">Nieaktywny</Badge>}
                    </div>

                    <div className="mt-4 min-w-0 text-sm">
                      <ClientContact client={client} />
                    </div>

                    <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
                      <div>
                        <dt className="text-xs text-ink-muted">Potw. i zreal.</dt>
                        <dd className="mt-1 text-sm font-medium tabular-nums text-ink">
                          {orderCount}
                        </dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-xs text-ink-muted">Wartość</dt>
                        <dd className="mt-1 text-sm font-medium tabular-nums text-ink">
                          {formatPLN(orderValue)}
                        </dd>
                      </div>
                    </dl>

                    <Button
                      aria-label={`Otwórz kartę klienta: ${client.name}`}
                      className="mt-4 w-full max-md:min-h-10"
                      onClick={() => openClient(client)}
                    >
                      Otwórz kartę
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <ClientModal
        client={clientModal.client}
        onClose={() => setClientModal((previous) => ({ ...previous, open: false }))}
        onSaved={() => void refetch()}
        open={clientModal.open}
        orders={selectedOrders}
      />
    </section>
  )
}
