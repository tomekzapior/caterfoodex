import type { ReactNode } from 'react'

export type BadgeTone = 'neutral' | 'faint' | 'olive' | 'amber' | 'brick' | 'info'

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-sunken text-ink-muted',
  faint: 'bg-sunken text-ink-faint',
  olive: 'bg-olive-tint text-olive-text',
  amber: 'bg-amber-tint text-amber-text',
  brick: 'bg-brick-tint text-brick-text',
  info: 'bg-info-tint text-info-text',
}

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-1 text-xs font-medium ${toneClasses[tone]}`}
    >
      {children}
    </span>
  )
}
