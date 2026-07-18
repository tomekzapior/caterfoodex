import {
  BarChart3,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { LogoMark } from './Logo'

const navigationItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/zamowienia', label: 'Zamówienia', icon: ClipboardList, end: false },
  { to: '/kuchnia', label: 'Kuchnia', icon: ChefHat, end: false },
  { to: '/klienci', label: 'Klienci', icon: Users, end: false },
  { to: '/raport', label: 'Raport', icon: BarChart3, end: false },
]

export function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const drawerRef = useRef<HTMLElement>(null)
  const mobileHeaderRef = useRef<HTMLElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileMenuOpen) return

    const drawer = drawerRef.current
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const inertBackground = [mobileHeaderRef.current, mainRef.current].filter(
      (element): element is HTMLElement => element != null,
    )

    inertBackground.forEach((element) => element.setAttribute('inert', ''))

    const focusFrame = window.requestAnimationFrame(() => {
      drawer?.querySelector<HTMLElement>('[data-drawer-close]')?.focus()
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMobileMenuOpen(false)
        return
      }

      if (event.key !== 'Tab' || !drawer) return

      const focusable = Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0)

      if (focusable.length === 0) {
        event.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const activeElement = document.activeElement

      if (event.shiftKey && (activeElement === first || !drawer.contains(activeElement))) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && (activeElement === last || !drawer.contains(activeElement))) {
        event.preventDefault()
        first?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', handleKeyDown)
      inertBackground.forEach((element) => element.removeAttribute('inert'))

      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [mobileMenuOpen])

  const handleSignOut = async () => {
    // scope local: wspólne konto demo, globalny signOut wylogowałby wszystkich odwiedzających
    const { error } = await supabase.auth.signOut({ scope: 'local' })

    if (!error) {
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className={'min-h-screen bg-bg'}>
      <header
        className={
          'fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 md:hidden'
        }
        ref={mobileHeaderRef}
      >
        <NavLink
          aria-label={'CaterFoodex - strona główna'}
          className={
            'inline-flex min-h-10 items-center gap-2 font-display text-lg leading-none text-ink focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper'
          }
          onClick={() => setMobileMenuOpen(false)}
          to={'/'}
        >
          <LogoMark className={'size-7 shrink-0'} />
          <span>CaterFoodex</span>
        </NavLink>
        <button
          aria-controls={'app-navigation'}
          aria-expanded={mobileMenuOpen}
          className={
            'inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-2 text-sm font-medium text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper'
          }
          onClick={() => setMobileMenuOpen(true)}
          type={'button'}
        >
          <Menu aria-hidden={'true'} className={'size-5'} />
          Menu
        </button>
      </header>

      <button
        aria-hidden="true"
        aria-label={'Zamknij menu'}
        className={
          'fixed inset-0 z-40 bg-[oklch(0.25_0.015_50/0.35)] transition-opacity duration-200 md:hidden ' +
          (mobileMenuOpen
            ? 'pointer-events-auto visible opacity-100'
            : 'pointer-events-none invisible opacity-0')
        }
        onClick={() => setMobileMenuOpen(false)}
        tabIndex={-1}
        type={'button'}
      />

      <aside
        aria-modal={mobileMenuOpen ? 'true' : undefined}
        className={
          'fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-line bg-surface transition-[transform,width] duration-200 ease-out md:visible md:z-40 md:w-14 md:translate-x-0 lg:w-60 ' +
          (mobileMenuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full')
        }
        id={'app-navigation'}
        ref={drawerRef}
        role={mobileMenuOpen ? 'dialog' : undefined}
      >
        <div
          className={
            'flex h-14 shrink-0 items-center justify-between border-b border-line px-4 md:h-20 md:justify-center md:px-2 lg:justify-between lg:px-6'
          }
        >
          <NavLink
            aria-label={'CaterFoodex - strona główna'}
            className={
              'inline-flex min-h-10 items-center gap-3 font-display text-xl leading-none text-ink focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 md:justify-center lg:justify-start'
            }
            onClick={() => setMobileMenuOpen(false)}
            to={'/'}
          >
            <LogoMark className={'size-7 shrink-0'} />
            <span className={'md:hidden lg:inline'}>CaterFoodex</span>
          </NavLink>
          <button
            aria-label={'Zamknij menu'}
            className={
              'inline-flex size-10 items-center justify-center rounded-sm text-ink-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper md:hidden'
            }
            data-drawer-close
            onClick={() => setMobileMenuOpen(false)}
            type={'button'}
          >
            <X aria-hidden={'true'} className={'size-5'} />
          </button>
        </div>

        <nav
          aria-label={'Główna nawigacja'}
          className={'flex flex-1 flex-col gap-1 px-2 py-6'}
        >
          {navigationItems.map((item) => {
            const Icon = item.icon

            return (
              <NavLink
                aria-label={item.label}
                className={({ isActive }) =>
                  'flex min-h-10 items-center justify-start gap-3 rounded-sm px-3 text-sm font-medium transition-colors duration-150 ease-out md:justify-center md:px-0 lg:justify-start lg:px-3 ' +
                  (isActive
                    ? 'bg-copper-tint text-copper-deep'
                    : 'text-ink-muted hover:bg-sunken hover:text-ink')
                }
                end={item.end}
                key={item.to}
                onClick={() => setMobileMenuOpen(false)}
                title={item.label}
                to={item.to}
              >
                <Icon aria-hidden={'true'} className={'size-5 shrink-0'} strokeWidth={1.8} />
                <span className={'md:hidden lg:inline'}>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className={'px-2 pb-4'}>
          <button
            aria-label={'Wyloguj'}
            className={
              'flex min-h-10 w-full items-center justify-start gap-3 rounded-sm px-3 text-sm font-medium text-ink-muted transition-colors duration-150 ease-out hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 disabled:opacity-50 md:justify-center md:px-0 lg:justify-start lg:px-3'
            }
            onClick={() => void handleSignOut()}
            title={'Wyloguj'}
            type={'button'}
          >
            <LogOut aria-hidden={'true'} className={'size-5 shrink-0'} strokeWidth={1.8} />
            <span className={'md:hidden lg:inline'}>Wyloguj</span>
          </button>
        </div>
      </aside>

      <main className={'min-h-screen pt-14 md:pl-14 md:pt-0 lg:pl-60'} ref={mainRef}>
        <div className={'mx-auto w-full max-w-[1440px] p-4 md:p-8 2xl:py-12'}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
