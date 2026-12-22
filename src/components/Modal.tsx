import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'

export function Modal({
  open,
  saving = false,
  onClose,
  title,
  children,
  footer,
  headerExtra,
  error,
  widthClass = 'lg:max-w-xl',
  panelClass = 'lg:max-h-[88dvh]',
  bodyClass = 'grow overflow-y-auto px-4 py-4 sm:px-6 sm:py-5',
}: {
  open: boolean
  saving?: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  headerExtra?: ReactNode
  // Błąd formularza: pasek pod nagłówkiem, widoczny bez przewijania.
  error?: string
  widthClass?: string
  panelClass?: string
  bodyClass?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // Przeglądarka ustawia fokus na pierwszym przycisku w nagłówku i Safari obrysowuje go ramką.
      // Fokus trafia na samo okno; pole formularza z autofocus zostaje nietknięte.
      const active = document.activeElement
      if (active instanceof HTMLElement && active.matches('a, button')) dialog.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (!saving && event.target === ref.current) onClose()
  }

  return (
    <dialog
      aria-label={title}
      className={
        'm-auto w-full bg-transparent p-0 outline-none max-lg:m-0 max-lg:h-dvh max-lg:max-h-none max-lg:w-screen max-lg:max-w-none lg:w-[calc(100%-3rem)] ' +
        widthClass
      }
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) onClose()
      }}
      onClick={handleBackdropClick}
      ref={ref}
      tabIndex={-1}
    >
      <div
        className={
          'flex max-h-dvh flex-col overflow-hidden bg-surface text-ink shadow-[0_8px_24px_oklch(0.24_0.03_165/0.18),0_24px_64px_oklch(0.24_0.03_165/0.16)] max-lg:h-full lg:rounded-lg ' +
          panelClass
        }
      >
        <div
          className={'flex shrink-0 items-center gap-3 border-b border-line py-3 pl-4 pr-2 sm:gap-4 sm:px-6'}
        >
          <h2 className={'shrink-0 whitespace-nowrap font-display text-lg leading-tight'}>{title}</h2>
          <div className={'flex min-w-0 grow flex-wrap items-center gap-3'}>{headerExtra}</div>
          <button
            aria-label={'Zamknij'}
            className={
              'inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-ink-muted transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine'
            }
            disabled={saving}
            onClick={onClose}
            type={'button'}
          >
            <X aria-hidden={'true'} className={'size-5'} />
          </button>
        </div>
        {error ? (
          <p
            className={'shrink-0 border-b border-line bg-brick-tint px-4 py-2.5 text-sm text-brick-text sm:px-6'}
            role={'alert'}
          >
            {error}
          </p>
        ) : null}
        <div className={bodyClass}>{children}</div>
        {footer ? (
          <div
            className={
              'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 lg:flex-nowrap lg:px-6 lg:py-4 max-lg:[&>button]:h-auto max-lg:[&>button]:min-h-10 max-lg:[&>button]:min-w-0 max-lg:[&>button]:max-w-full max-lg:[&>button]:whitespace-normal'
            }
          >
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  )
}
