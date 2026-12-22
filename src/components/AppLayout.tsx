import {
  BarChart3,
  BookOpen,
  ChefHat,
  ClipboardList,
  Code2,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { REPO_URL } from '../lib/links'
import { supabase } from '../lib/supabase'
import { AssistantModal, clearAssistantHistory } from './assistant/AssistantModal'
import { GuideModal, guideSeen, markGuideSeen } from './GuideModal'
import { LogoMark } from './Logo'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end: boolean
}

const navigationItems: NavItem[] = [
  { to: '/', label: 'Pulpit', icon: LayoutDashboard, end: true },
  { to: '/zamowienia', label: 'Zamówienia', icon: ClipboardList, end: false },
  { to: '/kuchnia', label: 'Kuchnia', icon: ChefHat, end: false },
  { to: '/klienci', label: 'Klienci', icon: Users, end: false },
  { to: '/raport', label: 'Raport', icon: BarChart3, end: false },
]

// Na telefonie cztery ekrany są w dolnym pasku, reszta w menu.
const bottomItems = navigationItems.slice(0, 4)
const menuItems = navigationItems.slice(4)

const railKey = 'caterfoodex-rail'
const desktopWidth = 1024
const wideWidth = 1280

function storedRail(): boolean | null {
  try {
    const value = localStorage.getItem(railKey)
    return value === 'open' ? true : value === 'closed' ? false : null
  } catch {
    return null
  }
}

// Szerokość okna razem z paskiem przewijania. Zapytanie CSS o szerokość w Safari zależy od tego,
// czy strona ma pasek przewijania, więc na granicy 1280 px pasek boczny zwijał się i rozwijał w pętli.
function useWindowAtLeast(width: number): boolean {
  const [matches, setMatches] = useState(() => window.innerWidth >= width)

  useEffect(() => {
    const update = () => setMatches(window.innerWidth >= width)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [width])

  return matches
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper'

function railItemClass(open: boolean, active = false): string {
  return (
    `flex min-h-10 w-full items-center gap-3 rounded-sm text-sm font-medium transition-colors duration-150 ease-out ${focusRing} ` +
    (open ? 'justify-start px-3 ' : 'justify-center px-0 ') +
    (active
      ? 'bg-rail-raised text-rail-ink [&>svg]:text-copper'
      : 'text-rail-muted hover:bg-rail-raised/60 hover:text-rail-ink')
  )
}

const sheetItemClass =
  'flex min-h-12 w-full items-center gap-3 rounded-sm px-3 text-left text-sm font-medium text-ink transition-colors hover:bg-pine-tint focus-visible:bg-pine-tint focus-visible:outline-none [&>svg]:text-pine'

/** Menu telefonu: arkusz wysuwany od dołu, nad rozmytym tłem. */
function MenuSheet({
  open,
  onClose,
  children,
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === ref.current) onClose()
  }

  return (
    <dialog
      aria-label="Menu"
      className="m-0 mt-auto w-screen max-w-none bg-transparent p-0 outline-none"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={handleBackdropClick}
      ref={ref}
      tabIndex={-1}
    >
      <div className="rounded-t-2xl bg-surface pb-[env(safe-area-inset-bottom,0px)] text-ink shadow-[0_-8px_32px_oklch(0.24_0.03_165/0.2)]">
        <div className="flex items-center justify-between py-2 pl-5 pr-2">
          <h2 className="font-display text-lg leading-tight">Menu</h2>
          <button
            aria-label="Zamknij menu"
            className="inline-flex size-11 items-center justify-center rounded-sm text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-0.5 px-2 pb-3">{children}</div>
      </div>
    </dialog>
  )
}

export function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const desktop = useWindowAtLeast(desktopWidth)
  const wide = useWindowAtLeast(wideWidth)
  const [railChoice, setRailChoice] = useState<boolean | null>(storedRail)
  const [menuOpen, setMenuOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(() => !guideSeen())

  // Od 1280 px pasek jest rozwinięty i przesuwa treść, a wybór użytkownika zostaje zapamiętany.
  // Na węższym oknie jest zwinięty do ikon; rozwinięty nakłada się na treść, żeby nie ścieśniać
  // tabel, i zwija się po przejściu na inny ekran.
  const [peek, setPeek] = useState(false)
  const railOpen = wide ? (railChoice ?? true) : peek

  useEffect(() => {
    setMenuOpen(false)
    setPeek(false)
  }, [location.pathname, desktop, wide])

  const toggleRail = () => {
    if (!wide) {
      setPeek((current) => !current)
      return
    }
    const next = !railOpen
    setRailChoice(next)
    try {
      localStorage.setItem(railKey, next ? 'open' : 'closed')
    } catch {
      // Bez zapisu wybór działa do odświeżenia strony.
    }
  }

  const closeGuide = () => {
    markGuideSeen()
    setGuideOpen(false)
  }

  const openAssistant = () => {
    setMenuOpen(false)
    setAssistantOpen(true)
  }

  const openGuide = () => {
    setMenuOpen(false)
    setGuideOpen(true)
  }

  const handleSignOut = async () => {
    // scope local: wspólne konto demo, globalny signOut wylogowałby wszystkich odwiedzających
    const { error } = await supabase.auth.signOut({ scope: 'local' })

    if (!error) {
      clearAssistantHistory()
      navigate('/login', { replace: true })
    }
  }

  const menuRouteActive = menuItems.some((item) => location.pathname.startsWith(item.to))
  const RailToggleIcon = railOpen ? PanelLeftClose : PanelLeftOpen

  return (
    <div className="min-h-screen bg-bg">
      {/* Telefon i tablet: górny pasek z logo i asystentem. */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between bg-rail pl-4 pr-2 text-rail-ink [--color-copper:var(--color-copper-bright)] lg:hidden">
        <NavLink
          aria-label="CaterFoodex - strona główna"
          className={`inline-flex min-h-10 items-center gap-2 font-display text-lg leading-none text-rail-ink focus-visible:rounded-sm ${focusRing}`}
          to="/"
        >
          <LogoMark className="size-7 shrink-0" />
          <span className="flex flex-col gap-1">
            <span>CaterFoodex</span>
            <span className="font-sans text-[0.6875rem] font-normal leading-none text-rail-muted">
              Tomasz Zapiór, demo portfolio
            </span>
          </span>
        </NavLink>
        <button
          className={`inline-flex min-h-10 items-center gap-2 rounded-sm px-3 text-sm font-medium text-rail-ink transition-colors hover:bg-rail-raised ${focusRing}`}
          onClick={openAssistant}
          type="button"
        >
          <Sparkles aria-hidden="true" className="size-5 text-copper" strokeWidth={1.8} />
          Asystent AI
        </button>
      </header>

      {/* Komputer: pasek boczny, zwijany do ikon. */}
      <aside
        className={
          'fixed inset-y-0 left-0 z-40 hidden flex-col overflow-x-hidden overflow-y-auto whitespace-nowrap bg-rail text-rail-ink transition-[width] duration-200 ease-out [--color-copper:var(--color-copper-bright)] motion-reduce:transition-none lg:flex ' +
          (railOpen ? 'w-56' : 'w-14') +
          (railOpen && !wide ? ' shadow-[8px_0_32px_oklch(0.16_0.03_165/0.35)]' : '')
        }
      >
        <div
          className={
            'flex h-[4.75rem] shrink-0 flex-col justify-center gap-1.5 ' +
            (railOpen ? 'px-5' : 'items-center px-2')
          }
        >
          <NavLink
            aria-label="CaterFoodex - strona główna"
            className={`inline-flex items-center gap-3 self-start font-display text-xl leading-none text-rail-ink focus-visible:rounded-sm ${focusRing} ${railOpen ? '' : 'self-center'}`}
            to="/"
          >
            <LogoMark className="size-7 shrink-0" />
            {railOpen ? <span>CaterFoodex</span> : null}
          </NavLink>
          {railOpen ? (
            <p className="text-xs leading-none text-rail-muted">Tomasz Zapiór, demo portfolio</p>
          ) : null}
        </div>

        <nav
          aria-label="Główna nawigacja"
          className={'flex flex-1 flex-col gap-1 pb-3 ' + (railOpen ? 'px-3' : 'px-2')}
        >
          <button
            aria-expanded={railOpen}
            aria-label={railOpen ? 'Zwiń pasek boczny' : 'Rozwiń pasek boczny'}
            className={railItemClass(railOpen)}
            onClick={toggleRail}
            title={railOpen ? undefined : 'Rozwiń pasek boczny'}
            type="button"
          >
            <RailToggleIcon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
            {railOpen ? <span>Zwiń pasek</span> : null}
          </button>
          <div className="mb-1 border-b border-rail-line pb-1" />
          {navigationItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                aria-label={item.label}
                className={({ isActive }) => railItemClass(railOpen, isActive)}
                end={item.end}
                key={item.to}
                title={railOpen ? undefined : item.label}
                to={item.to}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
                {railOpen ? <span>{item.label}</span> : null}
              </NavLink>
            )
          })}
          <button
            aria-label="Asystent AI"
            className={railItemClass(railOpen)}
            onClick={openAssistant}
            title={railOpen ? undefined : 'Asystent AI'}
            type="button"
          >
            <Sparkles aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
            {railOpen ? <span>Asystent AI</span> : null}
          </button>
        </nav>

        <div className={'flex flex-col gap-1 pb-4 ' + (railOpen ? 'px-3' : 'px-2')}>
          <button
            aria-label="Instrukcja"
            className={railItemClass(railOpen)}
            onClick={openGuide}
            title={railOpen ? undefined : 'Instrukcja'}
            type="button"
          >
            <BookOpen aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
            {railOpen ? <span>Instrukcja</span> : null}
          </button>
          <a
            aria-label="Zobacz kod na GitHubie"
            className={railItemClass(railOpen)}
            href={REPO_URL}
            rel="noreferrer"
            target="_blank"
            title={railOpen ? undefined : 'Zobacz kod na GitHubie'}
          >
            <Code2 aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
            {railOpen ? <span>Zobacz kod</span> : null}
          </a>
          <div className="mt-1 border-t border-rail-line pt-2">
            <button
              aria-label="Wyloguj"
              className={railItemClass(railOpen)}
              onClick={() => void handleSignOut()}
              title={railOpen ? undefined : 'Wyloguj'}
              type="button"
            >
              <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
              {railOpen ? <span>Wyloguj</span> : null}
            </button>
          </div>
        </div>
      </aside>

      <main
        className={
          'min-h-screen pt-14 pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] transition-[padding] duration-200 ease-out motion-reduce:transition-none lg:pb-0 lg:pt-0 ' +
          (railOpen && wide ? 'lg:pl-56' : 'lg:pl-14')
        }
      >
        <div className="@container w-full p-4 sm:p-5 lg:px-8 lg:py-7">
          <Outlet />
        </div>
      </main>

      {/* Telefon i tablet: dolny pasek nawigacji. */}
      <nav
        aria-label="Nawigacja"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
      >
        {bottomItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              className={({ isActive }) =>
                'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pine ' +
                (isActive
                  ? 'bg-pine-tint text-pine-deep shadow-[inset_0_2px_0_var(--color-pine)]'
                  : 'text-ink-muted')
              }
              end={item.end}
              key={item.to}
              to={item.to}
            >
              <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
              {item.label}
            </NavLink>
          )
        })}
        <button
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          className={
            'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pine ' +
            (menuOpen || menuRouteActive
              ? 'bg-pine-tint text-pine-deep shadow-[inset_0_2px_0_var(--color-pine)]'
              : 'text-ink-muted')
          }
          onClick={() => setMenuOpen(true)}
          type="button"
        >
          <Menu aria-hidden="true" className="size-5" strokeWidth={1.8} />
          Menu
        </button>
      </nav>

      <MenuSheet onClose={() => setMenuOpen(false)} open={menuOpen && !desktop}>
        {menuItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              className={({ isActive }) => sheetItemClass + (isActive ? ' bg-pine-tint' : '')}
              end={item.end}
              key={item.to}
              onClick={() => setMenuOpen(false)}
              to={item.to}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
              {item.label}
            </NavLink>
          )
        })}
        <button className={sheetItemClass} onClick={openAssistant} type="button">
          <Sparkles aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
          Asystent AI
        </button>
        <button className={sheetItemClass} onClick={openGuide} type="button">
          <BookOpen aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
          Instrukcja
        </button>
        <a
          className={sheetItemClass}
          href={REPO_URL}
          onClick={() => setMenuOpen(false)}
          rel="noreferrer"
          target="_blank"
        >
          <Code2 aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
          Zobacz kod na GitHubie
        </a>
        <button className={sheetItemClass} onClick={() => void handleSignOut()} type="button">
          <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.8} />
          Wyloguj
        </button>
      </MenuSheet>

      <AssistantModal onClose={() => setAssistantOpen(false)} open={assistantOpen} />
      <GuideModal onClose={closeGuide} onOpenAssistant={openAssistant} open={guideOpen} />
    </div>
  )
}
