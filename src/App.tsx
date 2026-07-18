import { lazy, Suspense, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { AppLayout } from './components/AppLayout'
import { supabase } from './lib/supabase'
import { LoginPage } from './pages/LoginPage'

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const OrdersView = lazy(() =>
  import('./components/orders/OrdersView').then((module) => ({ default: module.OrdersView })),
)
const KitchenPage = lazy(() =>
  import('./pages/KitchenPage').then((module) => ({ default: module.KitchenPage })),
)
const ClientsPage = lazy(() =>
  import('./pages/ClientsPage').then((module) => ({ default: module.ClientsPage })),
)
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })),
)
const OfferPage = lazy(() =>
  import('./pages/OfferPage').then((module) => ({ default: module.OfferPage })),
)

function RouteFallback() {
  return (
    <div
      aria-live="polite"
      className="flex min-h-48 items-center justify-center gap-3 text-sm text-ink-muted"
      role="status"
    >
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
      <span>Wczytywanie widoku</span>
    </div>
  )
}

function LazyRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>
}

function ProtectedRoutes() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return

      setSession(nextSession)
      setLoading(false)
    })

    void supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return

      setSession(data.session)
      setLoading(false)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center gap-3 bg-bg text-sm text-ink-muted"
        role="status"
      >
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
        <span>Sprawdzanie sesji</span>
      </div>
    )
  }

  return session ? <Outlet /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoutes />}>
          <Route
            path="zamowienia/:orderId/oferta"
            element={
              <LazyRoute>
                <OfferPage />
              </LazyRoute>
            }
          />
          <Route element={<AppLayout />}>
            <Route
              index
              element={
                <LazyRoute>
                  <DashboardPage />
                </LazyRoute>
              }
            />
            <Route
              path="zamowienia"
              element={
                <LazyRoute>
                  <OrdersView />
                </LazyRoute>
              }
            />
            <Route
              path="kuchnia"
              element={
                <LazyRoute>
                  <KitchenPage />
                </LazyRoute>
              }
            />
            <Route
              path="klienci"
              element={
                <LazyRoute>
                  <ClientsPage />
                </LazyRoute>
              }
            />
            <Route
              path="raport"
              element={
                <LazyRoute>
                  <ReportsPage />
                </LazyRoute>
              }
            />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
