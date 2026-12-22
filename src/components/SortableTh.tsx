import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'

// Klikalne wiersze tabel: mysz otwiera cały wiersz, a klawiatura i czytnik ekranu mają
// w pierwszej komórce przycisk z nazwą (RowOpenButton).
export function clickableRowProps(onActivate: () => void) {
  return {
    onClick: (event: MouseEvent<HTMLTableRowElement>) => {
      if (event.target instanceof Element && event.target.closest('a,button,input,select,textarea,[role="button"],[role="link"]')) return
      onActivate()
    },
  }
}

// Fokus na przycisku podświetla cały wiersz, tak jak najechanie myszą.
export const clickableRowFocus = 'has-[[data-row-open]:focus-visible]:bg-pine-tint'

/** Tekst pierwszej komórki jako przycisk: wygląda jak zwykły tekst, a czytnik ekranu ogłasza akcję. */
export function RowOpenButton({
  label,
  onOpen,
  children,
}: {
  label: string
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <button
      aria-label={label}
      className="cursor-pointer select-text text-left focus-visible:outline-none"
      data-row-open=""
      onClick={onOpen}
      type="button"
    >
      {children}
    </button>
  )
}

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
  align?: 'left' | 'right' | 'center'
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
        className={`group flex w-full items-center whitespace-nowrap px-4 py-3 text-xs font-medium uppercase tracking-[0.04em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pine ${
          align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
        } ${active ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
        onClick={() => onSort(sortKey, defaultDir)}
        type="button"
      >
        {/* Strzałka stoi poza tekstem, żeby nazwa kolumny równała się z danymi pod spodem. */}
        <span className="relative">
          {label}
          <Icon
            aria-hidden="true"
            className={`absolute top-1/2 size-3.5 -translate-y-1/2 ${
              align === 'right' ? 'right-full mr-1' : 'left-full ml-1'
            } ${
              active ? 'text-pine' : 'text-ink-faint opacity-0 transition-opacity group-hover:opacity-100'
            }`}
          />
        </span>
      </button>
    </th>
  )
}
