import { formatPLN, orderTotals } from '../../lib/calc'
import type { OrderWithItems } from '../../lib/types'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'

const dateFormat = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

function formatEventDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number)
  return dateFormat.format(new Date(year, month - 1, day))
}

function orderCountLabel(count: number): string {
  if (count === 1) return '1 zamówienie'
  if (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14)) {
    return `${count} zamówienia`
  }
  return `${count} zamówień`
}

export function ClientHistory({ orders }: { orders: OrderWithItems[] }) {
  const sortedOrders = [...orders].sort((left, right) =>
    right.event_date.localeCompare(left.event_date),
  )

  return (
    <section aria-labelledby="client-history-title" className="border-t border-line pt-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-lg leading-tight text-ink" id="client-history-title">
          Historia zamówień
        </h3>
        <span className="text-xs tabular-nums text-ink-faint">
          {orderCountLabel(orders.length)}
        </span>
      </div>

      {sortedOrders.length === 0 ? (
        <p className="mt-3 rounded-sm bg-sunken px-4 py-3 text-sm text-ink-muted">
          Ten klient nie ma jeszcze zamówień.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {sortedOrders.map((order) => {
            const total = orderTotals(order.items, order.delivery_price).total

            return (
              <li
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4"
                key={order.id}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium tabular-nums text-ink">{order.order_number}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {formatEventDate(order.event_date)}
                    {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                    {order.guest_count ? ` · ${order.guest_count} os.` : ''}
                  </p>
                </div>
                <div className="justify-self-start sm:justify-self-auto">
                  <OrderStatusBadge status={order.status} />
                </div>
                <span className="text-sm font-medium tabular-nums text-ink sm:min-w-24 sm:text-right">
                  {formatPLN(total)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
