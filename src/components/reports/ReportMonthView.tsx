import type { RankedClient, RankedDish } from '../../lib/analytics'
import { fcLevel, formatCount, formatPct0, formatPLN0, orderTotals } from '../../lib/calc'
import type { OrderWithItems } from '../../lib/types'
import { clickableRowFocus, clickableRowProps, RowOpenButton } from '../SortableTh'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'
import { ChartCard } from './ChartCard'
import { HorizontalBars } from './HorizontalBars'

const fcTextColor = {
  good: 'var(--color-olive-text)',
  ok: 'var(--color-amber-text)',
  high: 'var(--color-brick-text)',
}

const dayFormat = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: 'short' })
const thClass =
  'whitespace-nowrap px-2 py-2 text-xs font-medium uppercase tracking-[0.04em] text-ink-muted'
const tdClass = 'whitespace-nowrap px-2 py-2 text-sm'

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
    <div className="mt-3 grid min-w-0 gap-3 @duo:grid-cols-2 @desk:min-h-0 @desk:flex-1 @desk:grid-cols-12 @desk:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
      <ChartCard
        bodyClassName=""
        className="@duo:col-span-2 @desk:col-span-9 @desk:row-span-2"
        description="Potwierdzone i zrealizowane zamówienia z terminem w tym miesiącu."
        kind="table"
        title="Zamówienia w miesiącu"
      >
        {/* Telefon: zwarte karty zamiast tabeli. */}
        <ul className="divide-y divide-line @duo:hidden">
          {sorted.map((order) => {
            const totals = orderTotals(order.items, order.delivery_price)
            return (
              <li key={order.id}>
                <button
                  className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-left transition-colors active:bg-pine-tint focus-visible:bg-pine-tint focus-visible:outline-none"
                  onClick={() => onOpenOrder(order.id)}
                  type="button"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-sm font-medium text-ink">
                      {order.client_name}
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {formatPLN0(totals.total)}
                    </span>
                  </span>
                  <span className="flex items-baseline justify-between gap-3 text-xs tabular-nums text-ink-muted">
                    <span>
                      {order.order_number}, {dayFormat.format(new Date(`${order.event_date}T00:00:00`))}
                    </span>
                    <span style={{ color: fcTextColor[fcLevel(totals.fcPct)] }}>
                      food cost {formatPct0(totals.fcPct)}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <table className="hidden w-full border-collapse @duo:table">
          <thead>
            <tr>
              <th className={`${thClass} pl-4 text-left`}>Numer</th>
              <th className={`${thClass} text-left`}>Termin</th>
              <th className={`${thClass} text-left`}>Klient</th>
              <th className={`${thClass} text-center @max-[56rem]:hidden @desk:@max-[76rem]:hidden`}>Goście</th>
              <th className={`${thClass} text-right`}>Wartość netto</th>
              <th className={`${thClass} text-right`}>Food cost</th>
              <th className={`${thClass} pr-4 text-left`}>Status</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((order) => {
              const totals = orderTotals(order.items, order.delivery_price)
              return (
                <tr
                  className={`h-10 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus}`}
                  key={order.id}
                  {...clickableRowProps(() => onOpenOrder(order.id))}
                >
                  <td className={`${tdClass} pl-4 font-medium tabular-nums text-ink`}>
                    <RowOpenButton
                      label={`Otwórz zamówienie ${order.order_number}`}
                      onOpen={() => onOpenOrder(order.id)}
                    >
                      {order.order_number}
                    </RowOpenButton>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums text-ink-muted`}>
                    {dayFormat.format(new Date(`${order.event_date}T00:00:00`))}
                    {order.event_time ? `, ${order.event_time.slice(0, 5)}` : ''}
                  </td>
                  <td className={`${tdClass} max-w-0 w-full truncate text-ink`}>{order.client_name}</td>
                  <td className={`${tdClass} text-center tabular-nums text-ink-muted @max-[56rem]:hidden @desk:@max-[76rem]:hidden`}>
                    {order.guest_count != null ? formatCount(order.guest_count) : '-'}
                  </td>
                  <td className={`${tdClass} text-right font-medium tabular-nums text-ink`}>
                    {formatPLN0(totals.total)}
                  </td>
                  <td
                    className={`${tdClass} text-right tabular-nums`}
                    style={{ color: fcTextColor[fcLevel(totals.fcPct)] }}
                  >
                    {formatPct0(totals.fcPct)}
                  </td>
                  <td className={`${tdClass} pr-4`}>
                    <OrderStatusBadge status={order.status} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ChartCard>

      <ChartCard
        className="@desk:col-span-3"
        description="Przychód netto w wybranym miesiącu."
        kind="list"
        title="Klienci według przychodu"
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
        className="@desk:col-span-3"
        description="Przychód z menu w wybranym miesiącu."
        kind="list"
        title="Dania według przychodu"
      >
        <HorizontalBars
          emptyCopy="Brak pozycji dań w tym okresie."
          rows={dishes.map((dish) => ({
            // Danie po zmianie nazwy występuje w rankingu dwa razy, stąd nazwa w kluczu.
            key: `${dish.dishId}-${dish.dishName}`,
            name: dish.dishName,
            value: dish.revenue,
            sub: `${formatCount(dish.quantity)} porcji`,
          }))}
        />
      </ChartCard>
    </div>
  )
}
