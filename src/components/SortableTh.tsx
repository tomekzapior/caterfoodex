import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { useState } from 'react'
import type { KeyboardEvent } from 'react'

// Klikalne wiersze tabel: obsługa Enter/Spacji i fokusa dla klawiatury.
export function clickableRowProps(onActivate: () => void) {
  return {
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onActivate()
      }
    },
  }
}

export const clickableRowFocus =
  'focus-visible:outline-none focus-visible:bg-copper-tint'

export type SortDir = 'asc' | 'desc'

export interface SortState<K extends string> {
  key: K
  dir: SortDir
}

export function useSort<K extends string>(initialKey: K, initialDir: SortDir = 'asc') {
  const [sort, setSort] = useState<SortState<K>>({ key: initialKey, dir: initialDir })

  const toggle = (key: K, defaultDir: SortDir = 'asc') => {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir },
    )
  }

  return { sort, toggle }
}

export function compareValues(left: unknown, right: unknown, dir: SortDir): number {
  const factor = dir === 'asc' ? 1 : -1
  if (left == null && right == null) return 0
  if (left == null) return 1
  if (right == null) return -1
  if (typeof left === 'number' && typeof right === 'number') return (left - right) * factor
  return String(left).localeCompare(String(right), 'pl-PL', { numeric: true }) * factor
}

export function SortableTh<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  align = 'left',
  defaultDir = 'asc',
  className = '',
}: {
  label: string
  sortKey: K
  sort: SortState<K>
  onSort: (key: K, defaultDir: SortDir) => void
  align?: 'left' | 'right'
  defaultDir?: SortDir
  className?: string
}) {
  const active = sort.key === sortKey
  const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown

  return (
    <th
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-0 py-0 ${className}`}
      scope="col"
    >
      <button
        className={`group flex w-full items-center gap-1 px-4 py-3 text-xs font-medium uppercase tracking-[0.04em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-copper ${
          align === 'right' ? 'justify-end' : 'justify-start'
        } ${active ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
        onClick={() => onSort(sortKey, defaultDir)}
        type="button"
      >
        {label}
        <Icon
          aria-hidden="true"
          className={`size-3.5 shrink-0 ${
            active ? 'text-copper' : 'text-ink-faint opacity-0 transition-opacity group-hover:opacity-100'
          }`}
        />
      </button>
    </th>
  )
}
