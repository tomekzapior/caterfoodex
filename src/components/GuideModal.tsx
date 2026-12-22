import { BarChart3, ChefHat, ClipboardList, Sparkles, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from './Button'
import { Modal } from './Modal'

const storageKey = 'caterfoodex-guide-seen'

/** Instrukcja otwiera się sama tylko przy pierwszej wizycie w tej przeglądarce. */
export function guideSeen(): boolean {
  try {
    return localStorage.getItem(storageKey) === '1'
  } catch {
    return true
  }
}

export function markGuideSeen() {
  try {
    localStorage.setItem(storageKey, '1')
  } catch {
    // Bez zapisu instrukcja pokaże się ponownie, nic więcej się nie dzieje.
  }
}

interface Step {
  icon: LucideIcon
  title: string
  text: string
  to?: string
  action?: 'assistant'
}

const steps: Step[] = [
  {
    icon: ChefHat,
    title: 'Kuchnia',
    text: 'Zmień cenę surowca, a koszt dań z nim przeliczy się sam.',
    to: '/kuchnia',
  },
  {
    icon: ClipboardList,
    title: 'Zamówienia',
    text: 'Dodaj zamówienie, wybierz dania i zmień docelowy food cost, czyli udział kosztu surowców w cenie. Cena porcji i marża przeliczą się od razu.',
    to: '/zamowienia',
  },
  {
    icon: Users,
    title: 'Klienci',
    text: 'Otwórz kartę klienta, żeby zobaczyć jego dane i historię zamówień.',
    to: '/klienci',
  },
  {
    icon: BarChart3,
    title: 'Raport',
    text: 'Zobacz cały rok w liczbach i sezonowość sprzedaży w kolejnych miesiącach.',
    to: '/raport',
  },
  {
    icon: Sparkles,
    title: 'Asystent AI',
    text: 'Zapytaj zwykłym zdaniem: „Kto był największym klientem w tym roku?”',
    action: 'assistant',
  },
]

export function GuideModal({
  open,
  onClose,
  onOpenAssistant,
}: {
  open: boolean
  onClose: () => void
  onOpenAssistant: () => void
}) {
  const navigate = useNavigate()

  const go = (step: Step) => {
    onClose()
    if (step.action === 'assistant') onOpenAssistant()
    else if (step.to) navigate(step.to)
  }

  return (
    <Modal
      footer={
        <>
          <p className="mr-auto text-xs text-ink-muted max-sm:hidden">
            Wrócisz tu przyciskiem „Instrukcja” w menu.
          </p>
          <Button className="max-lg:h-10" onClick={onClose} variant="primary">
            Zaczynam
          </Button>
        </>
      }
      onClose={onClose}
      open={open}
      title="Jak przetestować demo"
      widthClass="lg:max-w-[40rem]"
    >
      <p className="text-sm text-ink-muted">
        CaterFoodex to panel managera firmy cateringowej. Wystarczy pięć minut, żeby przejść
        drogę od ceny surowca do marży na zamówieniu.
      </p>

      <ol className="mt-4 divide-y divide-line overflow-hidden rounded-md border border-line">
        {steps.map((step) => {
          const Icon = step.icon
          return (
            <li key={step.title}>
              <button
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-pine-tint focus-visible:bg-pine-tint focus-visible:outline-none"
                onClick={() => go(step)}
                type="button"
              >
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-pine" strokeWidth={1.8} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{step.title}</span>
                  <span className="mt-0.5 block text-sm text-ink-muted">{step.text}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      <p className="mt-4 text-sm text-ink-muted">
        Demo jest wspólne. Inni odwiedzający widzą wpisane dane do nocnego resetu, więc nie
        wpisuj prawdziwych.
      </p>
    </Modal>
  )
}
