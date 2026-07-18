import { inputClass } from '../Field'

export type ReportPeriodMode = 'month' | 'year'

const monthLabels = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('pl-PL', { month: 'long' }).format(new Date(2026, month, 1)),
)

interface Props {
  mode: ReportPeriodMode
  month: number
  year: number
  years: number[]
  onModeChange: (mode: ReportPeriodMode) => void
  onMonthChange: (month: number) => void
  onYearChange: (year: number) => void
}

export function ReportPeriodPicker({
  mode,
  month,
  year,
  years,
  onModeChange,
  onMonthChange,
  onYearChange,
}: Props) {
  const compactSelect = inputClass.replace('w-full ', '')

  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
      <div
        aria-label="Zakres raportu"
        className="flex h-9 shrink-0 items-center gap-0.5 rounded-sm bg-sunken p-0.5"
        role="group"
      >
        {(
          [
            { id: 'month', label: 'Miesiąc' },
            { id: 'year', label: 'Rok' },
          ] as const
        ).map((option) => (
          <button
            aria-pressed={mode === option.id}
            className={`h-8 rounded-[4px] px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper ${
              mode === option.id
                ? 'bg-surface text-ink shadow-[0_1px_2px_oklch(0.25_0.015_50/0.08)]'
                : 'text-ink-muted hover:text-ink'
            }`}
            key={option.id}
            onClick={() => onModeChange(option.id)}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>

      <select
        aria-label="Miesiąc"
        className={`${compactSelect} w-36 capitalize disabled:opacity-45`}
        disabled={mode === 'year'}
        onChange={(event) => onMonthChange(Number(event.target.value))}
        title={mode === 'year' ? 'Miesiąc nie dotyczy widoku rocznego' : undefined}
        value={month}
      >
        {monthLabels.map((label, index) => (
          <option key={label} value={index}>
            {label}
          </option>
        ))}
      </select>

      <select
        aria-label="Rok"
        className={`${compactSelect} w-24`}
        onChange={(event) => onYearChange(Number(event.target.value))}
        value={year}
      >
        {years.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}
