import { CalendarClock, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatPLN } from '../../lib/calc'
import { getOrderValue } from '../../lib/analytics'
import type { OrderWithItems } from '../../lib/types'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
  weekday: 'short',
})

function eventDateLabel(value: string): string {
  return dateFormatter.format(new Date(`${value}T12:00:00`))
}

export function UpcomingEvents({ orders }: { orders: OrderWithItems[] }) {
  return (
    <section
      aria-labelledby="upcoming-events-heading"
      className="flex min-h-0 flex-col overflow-hidden rounded-md border border-line bg-surface"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5">
        <div>
          <h2 className="font-display text-lg leading-tight text-ink" id="upcoming-events-heading">
            Nadchodzące eventy
          </h2>
          <p className="mt-1 text-xs text-ink-muted">Szkice, wyceny i potwierdzone, od dziś w górę.</p>
        </div>
        <Link
          className="inline-flex min-h-10 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-copper transition-colors hover:bg-copper-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper"
          to="/zamowienia"
        >
          Wszystkie
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </header>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-10 text-center">
          <CalendarClock aria-hidden="true" className="size-6 text-ink-faint" />
          <p className="mt-3 font-medium text-ink">Brak nadchodzących eventów</p>
          <p className="mt-1 max-w-[42ch] text-sm text-ink-muted">
            Nowe szkice, wyceny i potwierdzone zamówienia pojawią się tutaj według daty eventu.
          </p>
        </div>
      ) : (
        <ul className="min-h-0 divide-y divide-line overflow-hidden">
          {orders.map((order) => (
            <li
              className="flex flex-col gap-3 px-5 py-3 transition-colors hover:bg-copper-tint sm:grid sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4"
              key={order.id}
            >
              <time
                className="text-sm font-medium capitalize tabular-nums text-ink"
                dateTime={
                  order.event_time
                    ? `${order.event_date}T${order.event_time.slice(0, 5)}`
                    : order.event_date
                }
              >
                {eventDateLabel(order.event_date)}
                {order.event_time ? (
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    godz. {order.event_time.slice(0, 5)}
                  </span>
                ) : null}
              </time>

              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{order.client_name}</p>
                <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                  {order.order_number}
                  {order.guest_count ? ` · ${order.guest_count} gości` : ''}
                </p>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <OrderStatusBadge status={order.status} />
                <span className="min-w-24 text-right text-sm font-medium tabular-nums text-ink">
                  {formatPLN(getOrderValue(order))}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
