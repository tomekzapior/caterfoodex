import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  widthClass = 'md:max-w-xl',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  widthClass?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === ref.current) onClose()
  }

  return (
    <dialog
      aria-label={title}
      className={
        'm-auto w-full bg-transparent p-0 backdrop:bg-[oklch(0.25_0.015_50/0.35)] max-md:m-0 max-md:h-dvh max-md:max-h-none max-md:w-screen max-md:max-w-none ' +
        widthClass
      }
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={handleBackdropClick}
      ref={ref}
    >
      <div
        className={
          'flex max-h-dvh flex-col overflow-hidden bg-surface text-ink shadow-[0_4px_12px_oklch(0.25_0.015_50/0.10),0_12px_32px_oklch(0.25_0.015_50/0.08)] max-md:h-full md:max-h-[85dvh] md:rounded-lg md:border md:border-line'
        }
      >
        <div
          className={'flex shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4'}
        >
          <h2 className={'font-display text-lg leading-tight'}>{title}</h2>
          <button
            aria-label={'Zamknij'}
            className={
              'inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-ink-muted transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper'
            }
            onClick={onClose}
            type={'button'}
          >
            <X aria-hidden={'true'} className={'size-5'} />
          </button>
        </div>
        <div className={'grow overflow-y-auto px-6 py-5'}>{children}</div>
        {footer ? (
          <div
            className={
              'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 md:flex-nowrap md:px-6 md:py-4 max-md:[&>button]:h-auto max-md:[&>button]:min-h-10 max-md:[&>button]:min-w-0 max-md:[&>button]:max-w-full max-md:[&>button]:whitespace-normal'
            }
          >
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  )
}
