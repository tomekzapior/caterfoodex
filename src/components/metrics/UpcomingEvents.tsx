import { CalendarClock, ChevronRight } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { formatCount, formatPLN } from '../../lib/calc'
import { getOrderValue } from '../../lib/analytics'
import type { OrderWithItems } from '../../lib/types'
import { clickableRowFocus, clickableRowProps, RowOpenButton } from '../SortableTh'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
  weekday: 'short',
})

// "niedz. 27 gru": dzień tygodnia, dzień i miesiąc bez przecinka w środku.
function eventDateLabel(value: string): string {
  const parts = dateFormatter.formatToParts(new Date(`${value}T12:00:00`))
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')}`
}

const thClass =
  'px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted first:pl-5 last:pr-5'
const tdClass = 'px-3 py-2.5 text-sm first:pl-5 last:pr-5'

export function UpcomingEvents({ orders }: { orders: OrderWithItems[] }) {
  const navigate = useNavigate()
  const openOrder = (orderId: string) => navigate(`/zamowienia?zamowienie=${orderId}`)

  return (
    <section
      aria-labelledby="upcoming-events-heading"
      className="flex min-h-0 flex-col overflow-hidden rounded-md border border-line bg-surface"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div>
          <h2 className="font-display text-lg leading-tight text-ink" id="upcoming-events-heading">
            Najbliższe zamówienia
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Szkice, wyceny i potwierdzone zamówienia z terminem od dziś.
          </p>
        </div>
        <Link
          className="btn inline-flex min-h-10 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-pine [--btn-ripple:var(--color-pine)] hover:bg-pine-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
          to="/zamowienia"
        >
          Wszystkie zamówienia
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </header>

      {orders.length === 0 ? (
        <div className="flex grow flex-col items-center justify-center px-5 py-10 text-center">
          <CalendarClock aria-hidden="true" className="size-6 text-ink-faint" />
          <p className="mt-3 font-medium text-ink">Brak zamówień z terminem od dziś</p>
          <p className="mt-1 text-sm text-ink-muted">
            Nowe szkice, wyceny i potwierdzone zamówienia pojawią się tutaj według terminu.
          </p>
        </div>
      ) : (
        <>
          {/* Telefon i tablet: sześć najbliższych jako zwarte wiersze, cały wiersz otwiera zamówienie. */}
          <ul className="divide-y divide-line lg:hidden">
            {orders.slice(0, 6).map((order) => (
              <li key={order.id}>
                <button
                  className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-left transition-colors active:bg-pine-tint focus-visible:bg-pine-tint focus-visible:outline-none"
                  onClick={() => openOrder(order.id)}
                  type="button"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium text-ink">
                      {order.client_name}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {formatPLN(getOrderValue(order))}
                    </span>
                  </span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-xs tabular-nums text-ink-muted">
                      {eventDateLabel(order.event_date)}
                      {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                    </span>
                    <OrderStatusBadge status={order.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="scroll-area max-lg:hidden">
            <table className="w-full border-collapse">
              <caption className="sr-only">Najbliższe zamówienia według terminu</caption>
              <thead>
                <tr>
                  <th className={thClass} scope="col">
                    Numer
                  </th>
                  <th className={thClass} scope="col">
                    Termin
                  </th>
                  <th className={thClass} scope="col">
                    Klient
                  </th>
                  <th className={`${thClass} text-center`} scope="col">
                    Goście
                  </th>
                  <th className={`${thClass} text-right`} scope="col">
                    Wartość netto
                  </th>
                  <th className={thClass} scope="col">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr
                    className={`h-11 cursor-pointer border-t border-line transition-colors duration-150 hover:bg-pine-tint ${clickableRowFocus}`}
                    key={order.id}
                    {...clickableRowProps(() => openOrder(order.id))}
                  >
                    <td className={`${tdClass} font-medium tabular-nums text-ink`}>
                      <RowOpenButton
                        label={`Otwórz zamówienie ${order.order_number}`}
                        onOpen={() => openOrder(order.id)}
                      >
                        {order.order_number}
                      </RowOpenButton>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap tabular-nums text-ink-muted`}>
                      <time
                        dateTime={
                          order.event_time
                            ? `${order.event_date}T${order.event_time.slice(0, 5)}`
                            : order.event_date
                        }
                      >
                        {eventDateLabel(order.event_date)}
                        {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                      </time>
                    </td>
                    <td className={`${tdClass} w-[38%] max-w-0 truncate font-medium text-ink`}>
                      {order.client_name}
                    </td>
                    <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                      {order.guest_count != null ? formatCount(order.guest_count) : '-'}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-right font-medium tabular-nums text-ink`}>
                      {formatPLN(getOrderValue(order))}
                    </td>
                    <td className={tdClass}>
                      <OrderStatusBadge status={order.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
