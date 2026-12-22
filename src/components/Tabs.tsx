import { useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

export interface TabDefinition<T extends string> {
  id: T
  label: string
  tabId: string
  panelId: string
  count?: number
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  trailing,
}: {
  tabs: readonly TabDefinition<T>[]
  active: T
  onChange: (id: T) => void
  ariaLabel: string
  // Telefon: ikony akcji w tym samym wierszu co zakładki.
  trailing?: ReactNode
}) {
  const tabRefs = useRef(new Map<T, HTMLButtonElement>())

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null

    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex == null) return

    event.preventDefault()
    const nextTab = tabs[nextIndex]
    if (!nextTab) return

    onChange(nextTab.id)
    tabRefs.current.get(nextTab.id)?.focus()
  }

  return (
    <div className="flex items-center gap-1.5 border-b border-line max-lg:pb-1.5">
      <div aria-label={ariaLabel} className="-mb-px flex min-w-0 grow gap-0 max-lg:-mb-[calc(0.375rem+1px)] sm:gap-1" role="tablist">
        {tabs.map((tab, index) => {
          const isActive = tab.id === active
          return (
            <button
              aria-controls={tab.panelId}
              aria-selected={isActive}
              className={`inline-flex h-10 min-w-0 items-center justify-center gap-1.5 border-b-2 px-2.5 text-sm font-medium max-lg:h-[calc(2.5rem+0.375rem)] sm:gap-2 sm:px-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine focus-visible:ring-offset-2 ${
                isActive
                  ? 'border-pine text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
              id={tab.tabId}
              key={tab.id}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              ref={(element) => {
                if (element) tabRefs.current.set(tab.id, element)
                else tabRefs.current.delete(tab.id)
              }}
              role="tab"
              tabIndex={isActive ? 0 : -1}
              type="button"
            >
              {tab.label}
              {typeof tab.count === 'number' ? (
                <span className="rounded-sm bg-sunken px-1.5 py-0.5 text-xs tabular-nums text-ink-muted max-sm:hidden">
                  {tab.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-1.5 lg:hidden">{trailing}</div> : null}
    </div>
  )
}
