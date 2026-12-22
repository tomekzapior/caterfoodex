import { LoaderCircle, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatPLN, orderTotals, plural } from '../../lib/calc'
import type { Client, OrderWithItems } from '../../lib/types'
import { Badge } from '../Badge'
import { Button } from '../Button'
import { EmptyState } from '../EmptyState'
import { inputClass } from '../Field'
import { HeaderIconButton, PageHeader } from '../PageHeader'
import {
  SortableTh,
  clickableRowFocus,
  clickableRowProps,
  RowOpenButton,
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
          className="break-all text-ink-muted underline decoration-line underline-offset-2 transition-colors hover:text-pine focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
          href={`mailto:${client.email}`}
        >
          {client.email}
        </a>
      ) : null}
      {client.phone ? (
        <a
          className="tabular-nums text-ink-muted underline decoration-line underline-offset-2 transition-colors hover:text-pine focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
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
  const [searchOpen, setSearchOpen] = useState(false)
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
    <section aria-labelledby="page-title" className="page-fit">
      <PageHeader
        actions={
          <Button onClick={() => openClient(null)} variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            Nowy klient
          </Button>
        }
        description="Baza firm z kontaktami i historią zamówień."
        mobile={
          <>
            <HeaderIconButton
              label="Szukaj klienta"
              onClick={() => setSearchOpen((current) => !current)}
              pressed={searchOpen}
              tone={searchOpen || search ? 'active' : 'plain'}
            >
              <Search aria-hidden="true" className="size-5" />
            </HeaderIconButton>
            <HeaderIconButton label="Nowy klient" onClick={() => openClient(null)} tone="primary">
              <Plus aria-hidden="true" className="size-5" />
            </HeaderIconButton>
          </>
        }
        title="Klienci"
      />

      {loading ? (
        <div
          aria-live="polite"
          className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-pine" />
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
{searchOpen || search ? (
            <div className="relative mt-3 lg:hidden">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
              />
              <input
                aria-label="Szukaj klienta"
                autoFocus={searchOpen}
                className={`${inputClass} h-10 pl-9`}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nazwa, NIP albo kontakt"
                type="search"
                value={search}
              />
            </div>
          ) : null}
          <div className="relative mt-5 w-full max-w-sm shrink-0 max-lg:hidden">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
            />
            <input
              aria-label="Szukaj klienta"
              className={`${inputClass} max-lg:h-10 pl-9`}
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
              <div className="scroll-area mt-4 hidden rounded-md border border-line bg-surface lg:block">
                <table className="w-full border-collapse">
                  <caption className="sr-only">Lista klientów CaterFoodex</caption>
                  <thead>
                    <tr>
                      <SortableTh label="Klient" onSort={toggle} sort={sort} sortKey="name" />
                      <SortableTh
                        className="@max-[50rem]:hidden"
                        label="NIP"
                        onSort={toggle}
                        sort={sort}
                        sortKey="nip"
                      />
                      <th className={thClass} scope="col">Kontakt</th>
                      <SortableTh
                        align="center"
                        className="w-36"
                        defaultDir="desc"
                        label="Zamówienia"
                        onSort={toggle}
                        sort={sort}
                        sortKey="orders"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Wartość netto"
                        onSort={toggle}
                        sort={sort}
                        sortKey="value"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map(({ client, orderCount, orderValue }) => (
                      <tr
                        className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus}`}
                        key={client.id}
                        {...clickableRowProps(() => openClient(client))}
                      >
                        <td className={`${tdClass} max-w-72 font-medium text-ink`}>
                          <div className="flex items-center gap-2">
                            <RowOpenButton
                              label={`Otwórz kartę klienta ${client.name}`}
                              onOpen={() => openClient(client)}
                            >
                              {client.name}
                            </RowOpenButton>
                            {client.is_active ? null : <Badge tone="faint">Nieaktywny</Badge>}
                          </div>
                        </td>
                        <td className={`${tdClass} tabular-nums text-ink-muted @max-[50rem]:hidden`}>
                          {client.nip ?? '-'}
                        </td>
                        <td className={`${tdClass} max-w-64`}>
                          <ClientContact client={client} />
                        </td>
                        <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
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

              {/* Telefon i tablet: zwarte karty, cała karta otwiera kartę klienta. */}
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:hidden">
                {filteredRows.map(({ client, orderCount, orderValue }) => (
                  <li className="min-w-0" key={client.id}>
                    <button
                      aria-label={`Otwórz kartę klienta: ${client.name}`}
                      className="flex w-full flex-col gap-1 rounded-md border border-line bg-surface px-3.5 py-3 text-left transition-colors active:bg-pine-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
                      onClick={() => openClient(client)}
                      type="button"
                    >
                      <span className="font-medium text-ink">{client.name}</span>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-xs tabular-nums text-ink-muted">
                          {client.nip ? `NIP ${client.nip}` : 'Bez NIP-u'}
                          {client.is_active ? '' : ', nieaktywny'}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                          {formatPLN(orderValue)}
                        </span>
                      </span>
                      <span className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
                        <span className="min-w-0 truncate">
                          {[client.email, client.phone].filter(Boolean).join(', ') || 'Bez kontaktu'}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {orderCount} {plural(orderCount, 'zamówienie', 'zamówienia', 'zamówień')}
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
