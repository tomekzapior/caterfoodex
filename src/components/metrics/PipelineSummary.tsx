import { formatPLN0 } from '../../lib/calc'
import type { PipelineMetric } from '../../lib/analytics'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'

function orderCountLabel(count: number): string {
  if (count === 1) return '1 zamówienie'
  if (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14)) {
    return `${count} zamówienia`
  }
  return `${count} zamówień`
}

// Pasek pod wskaźnikami: ile zamówień z terminem w tym miesiącu jest w każdym statusie.
export function PipelineSummary({ metrics }: { metrics: PipelineMetric[] }) {
  return (
    <dl
      aria-label="Zamówienia z terminem w tym miesiącu według statusu"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line @duo:grid-cols-4"
    >
      {metrics.map((metric) => (
        <div
          className="flex items-center justify-between gap-x-3 gap-y-1.5 bg-surface px-4 py-2.5 max-xl:flex-col max-xl:items-start"
          key={metric.status}
        >
          <dt>
            <OrderStatusBadge status={metric.status} />
          </dt>
          <dd className="xl:text-right">
            <p className="text-sm font-medium tabular-nums text-ink">{orderCountLabel(metric.count)}</p>
            <p className="text-xs tabular-nums text-ink-muted">{formatPLN0(metric.value)} netto</p>
          </dd>
        </div>
      ))}
    </dl>
  )
}
