import type { RankedClient, RankedDish } from '../../lib/analytics'
import { fcLevel, formatPct0, formatPLN0, orderTotals } from '../../lib/calc'
import type { OrderWithItems } from '../../lib/types'
import { clickableRowFocus, clickableRowProps } from '../SortableTh'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'
import { ChartCard } from './ChartCard'
import { HorizontalBars } from './HorizontalBars'

const fcTextColor = {
  good: 'var(--color-olive-text)',
  ok: 'var(--color-amber-text)',
  high: 'var(--color-brick-text)',
}

const dayFormat = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: 'short' })

export function ReportMonthView({
  orders,
  clients,
  dishes,
  onOpenOrder,
}: {
  orders: OrderWithItems[]
  clients: RankedClient[]
  dishes: RankedDish[]
  onOpenOrder: (orderId: string) => void
}) {
  const sorted = [...orders].sort((left, right) => left.event_date.localeCompare(right.event_date))

  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <ChartCard
          bodyClassName="mt-5 h-64 min-w-0"
          description="Przychód netto w wybranym miesiącu."
          title="Top klienci"
        >
          <HorizontalBars
            emptyCopy="Brak klientów z przychodem w tym okresie."
            rows={clients.map((client) => ({
              key: client.clientId,
              name: client.clientName,
              value: client.revenue,
              sub: `${client.orderCount} zam.`,
            }))}
          />
        </ChartCard>
        <ChartCard
          bodyClassName="mt-5 h-64 min-w-0"
          description="Przychód z pozycji menu w wybranym miesiącu."
          title="Top dania"
        >
          <HorizontalBars
            emptyCopy="Brak pozycji dań w tym okresie."
            rows={dishes.map((dish) => ({
              key: dish.dishId,
              name: dish.dishName,
              value: dish.revenue,
              sub: `${new Intl.NumberFormat('pl-PL').format(dish.quantity)} porcji`,
            }))}
          />
        </ChartCard>
      </div>

      <ChartCard
        bodyClassName="mt-4 -mx-4 sm:-mx-5 overflow-x-auto"
        description="Potwierdzone i zrealizowane zamówienia z tego miesiąca."
        title="Zamówienia okresu"
      >
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="border-b border-line">
              <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted sm:px-5">
                Numer
              </th>
              <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                Termin
              </th>
              <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                Klient
              </th>
              <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                Goście
              </th>
              <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                Wartość netto
              </th>
              <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                FC
              </th>
              <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted sm:px-5">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((order) => {
              const totals = orderTotals(order.items, order.delivery_price)
              return (
                <tr
                  className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus}`}
                  key={order.id}
                  {...clickableRowProps(() => onOpenOrder(order.id))}
                >
                  <td className="px-4 py-2 text-sm font-medium tabular-nums text-ink sm:px-5">
                    {order.order_number}
                  </td>
                  <td className="px-3 py-2 text-sm tabular-nums text-ink-muted">
                    {dayFormat.format(new Date(`${order.event_date}T00:00:00`))}
                    {order.event_time ? ` · ${order.event_time.slice(0, 5)}` : ''}
                  </td>
                  <td className="max-w-52 truncate px-3 py-2 text-sm text-ink">
                    {order.client_name}
                  </td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-ink-muted">
                    {order.guest_count ?? '-'}
                  </td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-ink">
                    {formatPLN0(totals.total)}
                  </td>
                  <td
                    className="px-3 py-2 text-right text-sm tabular-nums"
                    style={{ color: fcTextColor[fcLevel(totals.fcPct)] }}
                  >
                    {formatPct0(totals.fcPct)}
                  </td>
                  <td className="px-4 py-2 sm:px-5">
                    <OrderStatusBadge status={order.status} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ChartCard>
    </div>
  )
}
