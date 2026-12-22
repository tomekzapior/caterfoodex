import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, CircleAlert, Copy, LoaderCircle, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { OfferDocument } from '../components/orders/OfferDocument'
import { fetchClients, fetchOrdersWithItems } from '../lib/api'
import { buildOfferSummary } from '../lib/offer'
import type { OfferAmountMode } from '../lib/offer'
import type { Client, OrderWithItems } from '../lib/types'

type PageState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'not-found' }
  | { status: 'ready'; client: Client | null; order: OrderWithItems }

type CopyState = 'idle' | 'copied' | 'error'

function BackToOrdersLink() {
  return (
    <Link
      className="btn inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-3 text-sm font-medium text-ink-muted [--btn-ripple:var(--color-pine)] hover:bg-pine-tint hover:text-pine-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine focus-visible:ring-offset-2"
      to="/zamowienia"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Wróć
    </Link>
  )
}

export function OfferPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const [pageState, setPageState] = useState<PageState>({ status: 'loading' })
  const copyRequest = useRef(0)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const [amountMode, setAmountMode] = useState<OfferAmountMode>('net')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    if (!orderId) {
      setPageState({ status: 'not-found' })
      return () => {
        active = false
      }
    }

    setPageState({ status: 'loading' })
    copyRequest.current++
    setCopyState('idle')

    void Promise.all([fetchOrdersWithItems(), fetchClients()])
      .then(([orders, clients]) => {
        if (!active) return

        const order = orders.find((candidate) => candidate.id === orderId)
        if (!order) {
          setPageState({ status: 'not-found' })
          return
        }

        setPageState({
          status: 'ready',
          order,
          client: clients.find((candidate) => candidate.id === order.client_id) ?? null,
        })
      })
      .catch((error: unknown) => {
        if (!active) return

        setPageState({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Nie udało się pobrać danych potrzebnych do oferty.',
        })
      })

    return () => {
      active = false
    }
  }, [orderId, reloadKey])

  useEffect(() => {
    const previousTitle = document.title
    document.title =
      pageState.status === 'ready'
        ? `Oferta ${pageState.order.order_number} | CaterFoodex`
        : 'Oferta | CaterFoodex'

    return () => {
      document.title = previousTitle
    }
  }, [pageState])

  async function handleCopy() {
    if (pageState.status !== 'ready' || pageState.order.status === 'cancelled') return

    const request = ++copyRequest.current
    try {
      if (!navigator.clipboard) throw new Error('Schowek jest niedostępny')

      await navigator.clipboard.writeText(
        buildOfferSummary(pageState.order, pageState.client, amountMode),
      )
      if (request === copyRequest.current) setCopyState('copied')
    } catch {
      if (request === copyRequest.current) setCopyState('error')
    }
  }

  return (
    <main className="offer-page">
      <header className="offer-actions">
        <div className="mx-auto flex w-full max-w-[56.25rem] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BackToOrdersLink />

          {pageState.status === 'ready' ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {pageState.order.status === 'cancelled' ? (
                <p className="w-full text-right text-xs font-medium text-brick-text" role="status">
                  Oferta anulowana. Kopiowanie i druk są wyłączone.
                </p>
              ) : null}
              <div
                aria-label="Rodzaj kwot na ofercie"
                className="flex h-9 items-center gap-0.5 rounded-sm bg-sunken p-0.5"
                role="group"
              >
                {(
                  [
                    { id: 'net', label: 'Netto' },
                    { id: 'gross', label: 'Brutto' },
                  ] as const
                ).map((option) => (
                  <button
                    aria-pressed={amountMode === option.id}
                    className={`btn h-8 rounded-[4px] px-3 text-sm font-medium [--btn-ripple:var(--color-pine)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine ${
                      amountMode === option.id
                        ? 'bg-surface text-ink shadow-[0_1px_2px_oklch(0.25_0.015_50/0.08)]'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                    key={option.id}
                    onClick={() => {
                      if (option.id === amountMode) return
                      copyRequest.current++
                      setCopyState('idle')
                      setAmountMode(option.id)
                    }}
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <Button
                disabled={pageState.order.status === 'cancelled'}
                onClick={() => void handleCopy()}
                title={
                  pageState.order.status === 'cancelled'
                    ? 'Anulowana oferta ma wyłączone kopiowanie'
                    : undefined
                }
                variant="secondary"
              >
                {copyState === 'copied' ? (
                  <Check aria-hidden="true" className="size-4 text-olive-text" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                {copyState === 'copied' ? 'Skopiowano' : 'Kopiuj podsumowanie'}
              </Button>
              <Button
                disabled={pageState.order.status === 'cancelled'}
                onClick={() => window.print()}
                title={
                  pageState.order.status === 'cancelled'
                    ? 'Anulowana oferta ma wyłączony druk'
                    : undefined
                }
                variant="primary"
              >
                <Printer aria-hidden="true" className="size-4" />
                Drukuj
              </Button>
            </div>
          ) : null}
        </div>
        <p aria-live="polite" className={copyState === 'error' ? 'text-center text-sm text-brick-text' : 'sr-only'}>
          {copyState === 'copied'
            ? 'Podsumowanie oferty skopiowano do schowka.'
            : copyState === 'error'
              ? 'Nie udało się skopiować podsumowania.'
              : ''}
        </p>
      </header>

      {pageState.status === 'loading' ? (
        <section
          aria-busy="true"
          className="flex min-h-[70vh] items-center justify-center gap-3 px-6 text-sm text-ink-muted"
          role="status"
        >
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-pine" />
          <span>Przygotowywanie oferty</span>
        </section>
      ) : null}

      {pageState.status === 'error' ? (
        <section className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 text-center">
          <span className="mb-4 inline-flex size-11 items-center justify-center rounded-md bg-brick-tint text-brick-text">
            <CircleAlert aria-hidden="true" className="size-5" />
          </span>
          <h1 className="font-display text-xl">Nie udało się otworzyć oferty</h1>
          <p className="mt-2 text-sm text-ink-muted">{pageState.message}</p>
          <Button className="mt-5" onClick={() => setReloadKey((value) => value + 1)}>
            Spróbuj ponownie
          </Button>
        </section>
      ) : null}

      {pageState.status === 'not-found' ? (
        <section className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 text-center">
          <span className="mb-4 inline-flex size-11 items-center justify-center rounded-md bg-sunken text-ink-muted">
            <CircleAlert aria-hidden="true" className="size-5" />
          </span>
          <h1 className="font-display text-xl">Nie znaleziono oferty</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Zamówienie nie istnieje albo zostało usunięte.
          </p>
        </section>
      ) : null}

      {pageState.status === 'ready' ? (
        <OfferDocument client={pageState.client} mode={amountMode} order={pageState.order} />
      ) : null}
    </main>
  )
}
