import { formatPLN0 } from '../../lib/calc'

export interface BarRow {
  key: string
  name: string
  value: number
  sub?: string
}

// Paski HTML zamiast recharts: gęstsze, czytelniejsze przy 5 pozycjach.
export function HorizontalBars({ rows, emptyCopy }: { rows: BarRow[]; emptyCopy: string }) {
  if (rows.length === 0) {
    return (
      <p className="flex h-full items-center justify-center text-sm text-ink-muted">{emptyCopy}</p>
    )
  }
  const max = Math.max(...rows.map((row) => row.value), 1)

  return (
    <ol className="flex h-full flex-col justify-center gap-4">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-medium text-ink">{row.name}</span>
            <span className="shrink-0 text-sm tabular-nums text-ink">{formatPLN0(row.value)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <div className="h-2 grow rounded-full bg-sunken">
              <div
                className="h-2 rounded-full bg-copper"
                style={{ width: `${Math.max(4, (row.value / max) * 100)}%` }}
              />
            </div>
            {row.sub ? (
              <span className="w-16 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                {row.sub}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
