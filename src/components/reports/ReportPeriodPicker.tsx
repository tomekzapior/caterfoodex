import { inputClass } from '../Field'

export type ReportPeriodMode = 'month' | 'year'

const monthLabels = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('pl-PL', { month: 'long' }).format(new Date(2026, month, 1)),
)

interface Props {
  mode: ReportPeriodMode
  month: number
  /** Miesiące (0-11) z danymi w wybranym roku. */
  months: number[]
  year: number
  years: number[]
  onModeChange: (mode: ReportPeriodMode) => void
  onMonthChange: (month: number) => void
  onYearChange: (year: number) => void
  /** Telefon: jeden wybór okresu („Cały rok” albo miesiąc) i rok, bez przełącznika. */
  compact?: boolean
}

export function ReportPeriodPicker({
  mode,
  month,
  months,
  year,
  years,
  onModeChange,
  onMonthChange,
  onYearChange,
  compact = false,
}: Props) {
  const compactSelect = inputClass.replace('w-full ', '')

  if (compact) {
    return (
      <>
        <select
          aria-label="Okres raportu"
          className={`${compactSelect} h-10 w-32`}
          onChange={(event) => {
            if (event.target.value === 'year') {
              onModeChange('year')
              return
            }
            onModeChange('month')
            onMonthChange(Number(event.target.value))
          }}
          value={mode === 'year' ? 'year' : month}
        >
          <option value="year">Cały rok</option>
          {(months.length > 0 ? months : [month]).map((index) => (
            <option key={index} value={index}>
              {monthLabels[index].charAt(0).toLocaleUpperCase('pl-PL') + monthLabels[index].slice(1)}
            </option>
          ))}
        </select>
        <select
          aria-label="Rok"
          className={`${compactSelect} h-10 w-20`}
          onChange={(event) => onYearChange(Number(event.target.value))}
          value={year}
        >
          {years.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </>
    )
  }

  return (
    <div className="flex items-center gap-2">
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
            className={`btn h-8 rounded-[4px] px-3 [--btn-ripple:var(--color-pine)] text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine ${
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
        {(months.length > 0 ? months : [month]).map((index) => (
          <option key={index} value={index}>
            {monthLabels[index]}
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
