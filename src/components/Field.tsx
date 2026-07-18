import type { ReactNode } from 'react'

export const inputClass =
  'h-9 w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors duration-150 placeholder:text-ink-faint focus:border-copper focus:ring-2 focus:ring-copper focus:ring-offset-2 focus:ring-offset-surface disabled:bg-sunken disabled:text-ink-muted'

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-medium text-ink-muted" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-brick-text" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-faint">{hint}</p>
      ) : null}
    </div>
  )
}
