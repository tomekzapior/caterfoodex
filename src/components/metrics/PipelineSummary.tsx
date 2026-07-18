import { Layers3 } from 'lucide-react'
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

export function PipelineSummary({ metrics }: { metrics: PipelineMetric[] }) {
  const hasOrders = metrics.some((metric) => metric.count > 0)

  return (
    <section
      aria-labelledby="pipeline-heading"
      className="flex min-h-0 flex-col overflow-hidden rounded-md border border-line bg-surface"
    >
      <header className="border-b border-line px-5 py-3.5">
        <h2 className="font-display text-lg leading-tight text-ink" id="pipeline-heading">
          Pipeline miesiąca
        </h2>
        <p className="mt-1 text-xs text-ink-muted">Zamówienia tego miesiąca według statusu.</p>
      </header>

      {!hasOrders ? (
        <div className="flex flex-col items-center px-5 py-10 text-center">
          <Layers3 aria-hidden="true" className="size-6 text-ink-faint" />
          <p className="mt-3 font-medium text-ink">Pipeline jest pusty</p>
          <p className="mt-1 text-sm text-ink-muted">
            W bieżącym miesiącu nie ma jeszcze zamówień.
          </p>
        </div>
      ) : (
        <dl className="grid min-h-0 grow content-stretch gap-px bg-line sm:grid-cols-2">
          {metrics.map((metric) => (
            <div className="bg-surface p-3.5" key={metric.status}>
              <dt>
                <OrderStatusBadge status={metric.status} />
              </dt>
              <dd className="mt-2.5">
                <p className="text-lg font-semibold tracking-tight tabular-nums text-ink">
                  {orderCountLabel(metric.count)}
                </p>
                <p className="mt-0.5 text-sm tabular-nums text-ink-muted">
                  {formatPLN0(metric.value)} netto
                </p>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
