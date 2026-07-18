import { useRef } from 'react'
import type { KeyboardEvent } from 'react'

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
}: {
  tabs: readonly TabDefinition<T>[]
  active: T
  onChange: (id: T) => void
  ariaLabel: string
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
    <div aria-label={ariaLabel} className="border-b border-line" role="tablist">
      <div className="-mb-px flex gap-1">
        {tabs.map((tab, index) => {
          const isActive = tab.id === active
          return (
            <button
              aria-controls={tab.panelId}
              aria-selected={isActive}
              className={`inline-flex h-10 items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 ${
                isActive
                  ? 'border-copper text-ink'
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
                <span className="rounded-sm bg-sunken px-1.5 py-0.5 text-xs tabular-nums text-ink-muted">
                  {tab.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
