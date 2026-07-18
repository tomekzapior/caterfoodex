import { Badge } from '../Badge'
import type { BadgeTone } from '../Badge'
import type { OrderStatus } from '../../lib/types'

const statusMeta: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Szkic', tone: 'neutral' },
  quoted: { label: 'Wycenione', tone: 'amber' },
  confirmed: { label: 'Potwierdzone', tone: 'info' },
  done: { label: 'Zrealizowane', tone: 'olive' },
  cancelled: { label: 'Anulowane', tone: 'faint' },
}

export function orderStatusLabel(status: OrderStatus): string {
  return statusMeta[status].label
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = statusMeta[status]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}
