import { cloneElement, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'

export const inputClass =
  'h-9 w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors duration-150 placeholder:text-ink-faint focus:border-pine focus:ring-2 focus:ring-pine focus:ring-offset-2 focus:ring-offset-surface disabled:bg-sunken disabled:text-ink-muted'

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
  const noteId = error || hint ? `${htmlFor}-note` : undefined
  // Gdy dzieckiem jest sama kontrolka, dostaje powiązanie z podpowiedzią albo błędem.
  const control =
    isValidElement(children) &&
    typeof children.type === 'string' &&
    ['input', 'select', 'textarea'].includes(children.type)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          'aria-describedby': noteId,
          'aria-invalid': error ? true : undefined,
        })
      : children

  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-medium text-ink-muted" htmlFor={htmlFor}>
        {label}
      </label>
      {control}
      {error ? (
        <p className="text-xs text-brick-text" id={noteId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-muted" id={noteId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
