import type { ReactNode } from 'react'

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="mt-8 flex flex-col items-center gap-3 rounded-md border border-line bg-surface px-6 py-12 text-center">
      <p className="font-display text-lg text-ink">{title}</p>
      <p className="max-w-[52ch] text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}
